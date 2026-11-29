import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadSilenceSettings, saveSilenceSettings } from "../../src/silence-settings.ts";

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-pi-silence-"));
  const filePath = path.join(dir, "silence.json");
  const env = { ...process.env, TALK_PI_SILENCE_PATH: filePath };

  assert.deepEqual(await loadSilenceSettings({ env }), { silenceMs: 1000, threshold: 400 });

  await saveSilenceSettings({ silenceMs: 1500, threshold: 200 }, { env });
  assert.deepEqual(await loadSilenceSettings({ env }), { silenceMs: 1500, threshold: 200 });

  await saveSilenceSettings({ silenceMs: 600 }, { env });
  assert.deepEqual(await loadSilenceSettings({ env }), { silenceMs: 600, threshold: 200 });

  await saveSilenceSettings({ silenceMs: 0 }, { env });
  assert.deepEqual(await loadSilenceSettings({ env }), { silenceMs: 0, threshold: 200 });

  fs.rmSync(dir, { recursive: true, force: true });
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
