import net from "node:net";
import { WyomingDecoder, encodeEvent, type WyomingMessage } from "./wyoming-framing.ts";

export type WyomingClientOptions = {
  host?: string;
  port?: number;
  onEvent?: (message: WyomingMessage) => void;
  onError?: (error: Error) => void;
  onClose?: () => void;
};

export type WyomingClient = {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  send(type: string, data?: Record<string, unknown>, payload?: Buffer): Promise<void>;
  isConnected(): boolean;
};

export function createWyomingClient(options: WyomingClientOptions = {}): WyomingClient {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 10700;
  const decoder = new WyomingDecoder();
  let socket: net.Socket | undefined;

  return {
    isConnected(): boolean {
      return socket !== undefined && !socket.destroyed;
    },

    async connect(): Promise<void> {
      if (socket !== undefined && !socket.destroyed) return;

      const sock = net.createConnection({ host, port });
      socket = sock;

      const connected = new Promise<void>((resolve, reject) => {
        sock.once("connect", () => resolve());
        sock.once("error", reject);
      });

      sock.on("data", (chunk) => {
        for (const message of decoder.push(chunk)) {
          if (message.type === "ping") {
            void this.send("pong", { text: message.data.text ?? null }).catch(() => undefined);
            continue;
          }
          options.onEvent?.(message);
        }
      });
      sock.on("error", (error) => {
        options.onError?.(error);
      });
      sock.on("close", () => {
        if (socket === sock) socket = undefined;
        options.onClose?.();
      });

      await connected;
      await this.send("describe");
      await this.send("ping", { text: null });
    },

    async disconnect(): Promise<void> {
      if (!socket) return;
      socket.destroy();
      socket = undefined;
    },

    async send(
      type: string,
      data: Record<string, unknown> = {},
      payload?: Buffer,
    ): Promise<void> {
      if (!socket) throw new Error("Wyoming client is not connected");
      const bytes = encodeEvent(type, data, payload);
      await new Promise<void>((resolve, reject) => {
        socket!.write(bytes, (error) => (error ? reject(error) : resolve()));
      });
    },
  };
}
