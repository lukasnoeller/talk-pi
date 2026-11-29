import assert from "node:assert/strict";
import { encodeEvent, WyomingDecoder } from "../../src/satellite/wyoming-framing.ts";

function run(): void {
  const describe = encodeEvent("describe");
  assert.equal(describe.toString("utf8"), '{"type":"describe"}\n');

  const decoder = new WyomingDecoder();
  const msgs1 = decoder.push(describe);
  assert.equal(msgs1.length, 1);
  assert.equal(msgs1[0]?.type, "describe");
  assert.deepEqual(msgs1[0]?.data, {});

  const msgs2 = decoder.push(encodeEvent("detection", { name: "do_you_read_me_hal" }));
  assert.equal(msgs2.length, 1);
  assert.equal(msgs2[0]?.type, "detection");
  assert.deepEqual(msgs2[0]?.data, { name: "do_you_read_me_hal" });

  const payload = Buffer.from([1, 2, 3, 4, 5]);
  const msgs3 = decoder.push(
    encodeEvent("audio-chunk", { rate: 16000, width: 2, channels: 1 }, payload),
  );
  assert.equal(msgs3.length, 1);
  assert.equal(msgs3[0]?.type, "audio-chunk");
  assert.equal(msgs3[0]?.data.rate, 16000);
  assert.equal(msgs3[0]?.data.width, 2);
  assert.equal(msgs3[0]?.data.channels, 1);
  assert.deepEqual(msgs3[0]?.payload, payload);

  const combined = Buffer.concat([
    encodeEvent("describe"),
    encodeEvent("detection", { name: "hal" }),
  ]);
  const msgs4 = new WyomingDecoder().push(combined);
  assert.equal(msgs4.length, 2);
  assert.equal(msgs4[0]?.type, "describe");
  assert.equal(msgs4[1]?.type, "detection");

  const splitDecoder = new WyomingDecoder();
  const event = encodeEvent("audio-chunk", { rate: 16000, width: 2, channels: 1 }, Buffer.from([9, 9, 9]));
  assert.equal(splitDecoder.push(event.subarray(0, 5)).length, 0);
  const tail = splitDecoder.push(event.subarray(5));
  assert.equal(tail.length, 1);
  assert.deepEqual(tail[0]?.payload, Buffer.from([9, 9, 9]));
}

run();
