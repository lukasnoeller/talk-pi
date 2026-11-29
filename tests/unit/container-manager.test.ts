import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createContainerManager } from "../../src/satellite/container-manager.ts";

async function run() {
  const calls: Array<{ bin: string; args: string[]; cwd: string }> = [];
  let nextExitCode = 0;

  const fakeSpawn = ((bin: string, args: string[], opts: { cwd?: string }) => {
    calls.push({ bin, args, cwd: opts.cwd ?? "" });
    const child = new EventEmitter() as EventEmitter & { stderr: EventEmitter };
    child.stderr = new EventEmitter();
    queueMicrotask(() => child.emit("close", nextExitCode));
    return child as never;
  }) as never;

  const manager = createContainerManager({ composeDir: "/tmp/fake-project", spawnImpl: fakeSpawn });

  await manager.start();
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.bin, "docker");
  assert.deepEqual(calls[0]?.args, ["compose", "up", "-d"]);
  assert.equal(calls[0]?.cwd, "/tmp/fake-project");

  await manager.stop();
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1]?.args, ["compose", "stop"]);
  assert.equal(calls[1]?.cwd, "/tmp/fake-project");

  nextExitCode = 1;
  let failed = false;
  try {
    await manager.start();
  } catch {
    failed = true;
  }
  assert.equal(failed, true);
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
