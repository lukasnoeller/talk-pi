import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadModeSetting, saveModeSetting } from "../../src/mode-settings.ts";

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-pi-mode-"));
  const filePath = path.join(dir, "mode.json");
  const env = { ...process.env, TALK_PI_MODE_PATH: filePath };

  assert.equal(await loadModeSetting({ env }), "push-to-talk");

  await saveModeSetting("headless", { env });
  assert.equal(await loadModeSetting({ env }), "headless");

  await saveModeSetting("push-to-talk", { env });
  assert.equal(await loadModeSetting({ env }), "push-to-talk");

  fs.rmSync(dir, { recursive: true, force: true });
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
