import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createPlaybackQueue, type SpeechPhase } from "../../src/tts/playback-queue.ts";

function makeSynthesize(dir: string) {
  return async (text: string) => {
    const audioPath = path.join(dir, "reply.wav");
    fs.writeFileSync(audioPath, text);
    return { audioPath };
  };
}

async function runHappyPath() {
  const phases: SpeechPhase[] = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-pi-phase-"));

  const queue = createPlaybackQueue({
    onSpeechPhase: (phase) => phases.push(phase),
    synthesize: makeSynthesize(dir),
    player: {
      async play() {},
      async stop() {},
      isPlaying() {
        return false;
      },
    },
  });

  await queue.enqueue("hello");
  assert.deepEqual(phases, ["thinking", "speaking", "idle"]);
}

async function runStopDuringPlayback() {
  const phases: SpeechPhase[] = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-pi-phase-stop-"));
  let resolvePlay: (() => void) | undefined;

  const queue = createPlaybackQueue({
    onSpeechPhase: (phase) => phases.push(phase),
    synthesize: makeSynthesize(dir),
    player: {
      play() {
        return new Promise<void>((resolve) => {
          resolvePlay = resolve;
        });
      },
      async stop() {},
      isPlaying() {
        return false;
      },
    },
  });

  const pending = queue.enqueue("hello");
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(phases, ["thinking", "speaking"]);

  await queue.stop();
  resolvePlay?.();
  await pending;

  assert.deepEqual(phases, ["thinking", "speaking", "idle"]);
}

async function run() {
  await runHappyPath();
  await runStopDuringPlayback();
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
