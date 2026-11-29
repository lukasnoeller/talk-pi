// Wyoming protocol framing.
//
// Each event is a JSON header line terminated by a newline, optionally
// followed by a JSON "data" payload and then a raw binary "payload". The
// header carries the byte lengths of the two trailing parts, matching the
// Python `wyoming` library's async_read_event / async_write_event.

export type WyomingMessage = {
  type: string;
  data: Record<string, unknown>;
  payload?: Buffer;
};

export function encodeEvent(
  type: string,
  data: Record<string, unknown> = {},
  payload?: Buffer,
): Buffer {
  const header: Record<string, unknown> = { type };

  let dataBytes: Buffer | undefined;
  const dataKeys = Object.keys(data ?? {});
  if (dataKeys.length > 0) {
    dataBytes = Buffer.from(JSON.stringify(data), "utf8");
    header.data_length = dataBytes.length;
  }

  const payloadBytes = payload && payload.length > 0 ? payload : undefined;
  if (payloadBytes) {
    header.payload_length = payloadBytes.length;
  }

  const parts: Buffer[] = [Buffer.from(`${JSON.stringify(header)}\n`, "utf8")];
  if (dataBytes) parts.push(dataBytes);
  if (payloadBytes) parts.push(payloadBytes);
  return Buffer.concat(parts);
}

type DecoderState =
  | { stage: "header" }
  | { stage: "data"; type: string; dataLength: number; payloadLength: number }
  | {
      stage: "payload";
      type: string;
      data: Record<string, unknown>;
      payloadLength: number;
    };

export class WyomingDecoder {
  private buffer = Buffer.alloc(0);
  private state: DecoderState = { stage: "header" };

  push(chunk: Buffer): WyomingMessage[] {
    this.buffer =
      this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);
    const messages: WyomingMessage[] = [];

    while (true) {
      const state = this.state;

      if (state.stage === "header") {
        const newline = this.buffer.indexOf(0x0a);
        if (newline < 0) break;

        const line = this.buffer.subarray(0, newline).toString("utf8").trim();
        this.buffer = this.buffer.subarray(newline + 1);
        if (!line) continue;

        let header: {
          type?: unknown;
          data_length?: unknown;
          payload_length?: unknown;
        };
        try {
          header = JSON.parse(line) as typeof header;
        } catch {
          continue;
        }

        const type = typeof header.type === "string" ? header.type : "";
        const dataLength =
          typeof header.data_length === "number" ? header.data_length : 0;
        const payloadLength =
          typeof header.payload_length === "number" ? header.payload_length : 0;

        if (dataLength > 0) {
          this.state = { stage: "data", type, dataLength, payloadLength };
        } else if (payloadLength > 0) {
          this.state = { stage: "payload", type, data: {}, payloadLength };
        } else {
          messages.push({ type, data: {} });
        }
        continue;
      }

      if (state.stage === "data") {
        if (this.buffer.length < state.dataLength) break;

        const raw = this.buffer.subarray(0, state.dataLength);
        this.buffer = this.buffer.subarray(state.dataLength);

        let data: Record<string, unknown> = {};
        try {
          const parsed = JSON.parse(raw.toString("utf8"));
          if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>;
        } catch {
          data = {};
        }

        if (state.payloadLength > 0) {
          this.state = {
            stage: "payload",
            type: state.type,
            data,
            payloadLength: state.payloadLength,
          };
        } else {
          messages.push({ type: state.type, data });
          this.state = { stage: "header" };
        }
        continue;
      }

      if (this.buffer.length < state.payloadLength) break;

      const payload = Buffer.from(this.buffer.subarray(0, state.payloadLength));
      this.buffer = this.buffer.subarray(state.payloadLength);
      messages.push({ type: state.type, data: state.data, payload });
      this.state = { stage: "header" };
    }

    return messages;
  }
}
