import assert from "node:assert/strict";
import { createSilenceDetector } from "../../src/headless/silence-detector.ts";

function makePcm(sampleValue: number, samples: number): Buffer {
  const buffer = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i += 1) {
    buffer.writeInt16LE(sampleValue, i * 2);
  }
  return buffer;
}

function run(): void {
  const detector = createSilenceDetector({ threshold: 500, silenceMs: 100 });

  assert.equal(detector.push(makePcm(0, 16000)), false);
  assert.equal(detector.speechDetected(), false);

  assert.equal(detector.push(makePcm(8000, 16000)), false);
  assert.equal(detector.speechDetected(), true);

  assert.equal(detector.push(makePcm(0, 960)), false);

  assert.equal(detector.push(makePcm(0, 960)), true);

  detector.reset();
  assert.equal(detector.speechDetected(), false);
  assert.equal(detector.push(makePcm(0, 3200)), false);
}

run();
