import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHeadlessSession } from "../../src/headless/headless-session.ts";

function makePcm(sampleValue: number, samples: number): Buffer {
  const buffer = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i += 1) {
    buffer.writeInt16LE(sampleValue, i * 2);
  }
  return buffer;
}

async function run() {
  const wavDir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-pi-headless-"));
  const sent: Array<{ type: string; data: Record<string, unknown> }> = [];
  const transcripts: string[] = [];
  const notifications: string[] = [];
  let onEvent: ((message: unknown) => void) | undefined;

  const fakeClient = {
    connect: async () => undefined,
    disconnect: async () => undefined,
    send: async (type: string, data: Record<string, unknown> = {}) => {
      sent.push({ type, data });
    },
  };

  const session = createHeadlessSession({
    wavDir,
    silenceThreshold: 500,
    silenceMs: 100,
    clientFactory: ((options: { onEvent: (message: unknown) => void }) => {
      onEvent = options.onEvent;
      return fakeClient as never;
    }) as never,
    transcribe: async () => "what is the weather",
    onTranscript: (text) => {
      transcripts.push(text);
    },
    onNotify: (message) => {
      notifications.push(message);
    },
  });

  await session.start();
  assert.equal(session.isActive(), true);

  onEvent?.({ type: "detection", data: {} });
  assert.ok(notifications.some((message) => message.includes("Listening")));

  onEvent?.({
    type: "audio-chunk",
    data: { rate: 16000, width: 2, channels: 1 },
    payload: makePcm(8000, 16000),
  });

  onEvent?.({
    type: "audio-chunk",
    data: { rate: 16000, width: 2, channels: 1 },
    payload: makePcm(0, 3200),
  });

  await new Promise((resolve) => setTimeout(resolve, 100));

  assert.deepEqual(transcripts, ["what is the weather"]);
  assert.ok(
    sent.some((entry) => entry.type === "transcript" && entry.data.text === "what is the weather"),
  );

  await session.stop();
  assert.equal(session.isActive(), false);

  fs.rmSync(wavDir, { recursive: true, force: true });
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
