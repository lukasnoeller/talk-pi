import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";

export type ContainerManagerOptions = {
  composeDir?: string;
  dockerBin?: string;
  spawnImpl?: typeof spawn;
};

export type ContainerManager = {
  start(): Promise<void>;
  stop(): Promise<void>;
};

function defaultComposeDir(): string {
  return path.join(os.homedir(), "pi-hal-9000");
}

export function createContainerManager(options: ContainerManagerOptions = {}): ContainerManager {
  const composeDir = options.composeDir?.trim() || defaultComposeDir();
  const dockerBin = options.dockerBin?.trim() || "docker";
  const spawnImpl = options.spawnImpl ?? spawn;

  const run = (args: string[]): Promise<void> =>
    new Promise((resolve, reject) => {
      const child = spawnImpl(dockerBin, ["compose", ...args], {
        cwd: composeDir,
        stdio: ["ignore", "ignore", "pipe"],
      });

      let stderr = "";
      child.stderr?.on("data", (chunk) => {
        stderr += String(chunk);
      });
      child.once("error", (error) => {
        reject(error);
      });
      child.once("close", (code) => {
        if (code === 0) {
          resolve();
          return;
        }
        reject(
          new Error(
            stderr.trim() || `docker compose ${args.join(" ")} exited with code ${code}`,
          ),
        );
      });
    });

  return {
    async start(): Promise<void> {
      await run(["up", "-d"]);
    },
    async stop(): Promise<void> {
      await run(["stop"]);
    },
  };
}
