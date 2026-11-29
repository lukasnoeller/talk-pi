import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createWyomingClient,
  type WyomingClient,
  type WyomingClientOptions,
  type WyomingMessage,
} from "../satellite/wyoming-client.ts";
import { createSilenceDetector } from "./silence-detector.ts";

export type HeadlessSessionOptions = {
  host?: string;
  port?: number;
  silenceThreshold?: number | (() => number);
  silenceMs?: number | (() => number);
  maxUtteranceMs?: number;
  wavDir?: string;
  connectRetries?: number;
  connectRetryDelayMs?: number;
  clientFactory?: (options: WyomingClientOptions) => WyomingClient;
  transcribe: (wavPath: string) => Promise<string>;
  onTranscript: (text: string) => void;
  onNotify?: (message: string, level: "info" | "warning" | "error") => void;
};

export type HeadlessSession = {
  start(): Promise<void>;
  stop(): Promise<void>;
  isActive(): boolean;
};

function writeWav(
  filePath: string,
  pcm: Buffer,
  sampleRate: number,
  channels: number,
  width: number,
): void {
  const blockAlign = channels * width;
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(width * 8, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(pcm.length, 40);

  fs.writeFileSync(filePath, Buffer.concat([header, pcm]));
}

function defaultWavDir(): string {
  return path.join(os.homedir(), ".pi", "agent", "extensions", "talk-pi", "voice-recordings");
}

export function createHeadlessSession(options: HeadlessSessionOptions): HeadlessSession {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 10700;
  const wavDir = options.wavDir?.trim() || defaultWavDir();
  const maxUtteranceMs = options.maxUtteranceMs ?? 15000;
  const connectRetries = options.connectRetries ?? 10;
  const connectRetryDelayMs = options.connectRetryDelayMs ?? 1000;

  let client: WyomingClient | undefined;
  let stopped = false;
  let listening = false;
  let pcmChunks: Buffer[] = [];
  const resolveValue = (value: number | (() => number) | undefined, fallback: number): number => {
    if (typeof value === "function") return value();
    return value ?? fallback;
  };

  let detector = createSilenceDetector({
    threshold: resolveValue(options.silenceThreshold, 400),
    silenceMs: resolveValue(options.silenceMs, 1000),
  });
  let audioRate = 16000;
  let audioWidth = 2;
  let audioChannels = 1;
  let utteranceStartedAt = 0;

  const resetUtterance = (): void => {
    listening = false;
    pcmChunks = [];
    detector.reset();
    utteranceStartedAt = 0;
  };

  const finalize = async (): Promise<void> => {
    if (!listening) return;
    listening = false;
    const pcm = Buffer.concat(pcmChunks);
    pcmChunks = [];
    detector.reset();

    const currentClient = client;
    if (!currentClient) return;

    let text = "";
    if (pcm.length > 0) {
      const filePath = path.join(wavDir, `talk-pi-headless-${Date.now()}.wav`);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      writeWav(filePath, pcm, audioRate, audioChannels, audioWidth);

      try {
        text = String(await options.transcribe(filePath)).trim();
      } catch (error) {
        options.onNotify?.(
          `Headless transcription failed: ${error instanceof Error ? error.message : String(error)}`,
          "error",
        );
      } finally {
        await fs.promises.unlink(filePath).catch(() => undefined);
      }
    }

    await currentClient.send("transcript", { text }).catch(() => undefined);

    if (text) {
      options.onTranscript(text);
    }
  };

  const handleEvent = (message: WyomingMessage): void => {
    if (message.type === "detection") {
      listening = true;
      pcmChunks = [];
      detector = createSilenceDetector({
        threshold: resolveValue(options.silenceThreshold, 400),
        silenceMs: resolveValue(options.silenceMs, 1000),
      });
      utteranceStartedAt = Date.now();
      options.onNotify?.("Listening…", "info");
      return;
    }

    if (message.type === "audio-chunk") {
      if (!listening || !message.payload) return;
      if (typeof message.data.rate === "number") audioRate = message.data.rate;
      if (typeof message.data.width === "number") audioWidth = message.data.width;
      if (typeof message.data.channels === "number") audioChannels = message.data.channels;

      pcmChunks.push(message.payload);
      const done = detector.push(message.payload);
      const tooLong = Date.now() - utteranceStartedAt >= maxUtteranceMs;
      if (done || tooLong) {
        void finalize();
      }
      return;
    }

    if (message.type === "streaming-stopped" || message.type === "satellite-disconnected") {
      if (listening) {
        void finalize();
      }
    }
  };

  return {
    isActive(): boolean {
      return client !== undefined;
    },

    async start(): Promise<void> {
      if (client) return;
      stopped = false;
      resetUtterance();

      const factory = options.clientFactory ?? createWyomingClient;
      client = factory({
        host,
        port,
        onEvent: handleEvent,
        onError: (error) => options.onNotify?.(`Satellite connection error: ${error.message}`, "error"),
        onClose: () => {
          if (stopped) return;
          resetUtterance();
          options.onNotify?.("Satellite disconnected", "warning");
        },
      });

      let lastError: unknown;
      for (let attempt = 0; attempt < connectRetries; attempt += 1) {
        try {
          await client.connect();
          options.onNotify?.("Connected to satellite", "info");
          return;
        } catch (error) {
          lastError = error;
          await new Promise((resolve) => setTimeout(resolve, connectRetryDelayMs));
        }
      }

      const failedClient = client;
      client = undefined;
      await failedClient.disconnect().catch(() => undefined);
      throw new Error(
        `Unable to connect to satellite: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
      );
    },

    async stop(): Promise<void> {
      stopped = true;
      resetUtterance();
      const currentClient = client;
      client = undefined;
      if (currentClient) {
        await currentClient.disconnect().catch(() => undefined);
      }
    },
  };
}
