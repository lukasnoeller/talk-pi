import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type TalkPiMode = "push-to-talk" | "headless";

export type ModeSettingsOptions = {
  env?: NodeJS.ProcessEnv;
};

const DEFAULT_MODE: TalkPiMode = "push-to-talk";

function modeFilePath(env: NodeJS.ProcessEnv): string {
  return env.TALK_PI_MODE_PATH?.trim() || path.join(os.homedir(), ".pi", "talk-pi-mode.json");
}

export async function loadModeSetting(options: ModeSettingsOptions = {}): Promise<TalkPiMode> {
  const env = options.env ?? process.env;
  try {
    const raw = await fs.readFile(modeFilePath(env), "utf8");
    const parsed = JSON.parse(raw) as { mode?: unknown };
    return parsed.mode === "headless" ? "headless" : "push-to-talk";
  } catch {
    return DEFAULT_MODE;
  }
}

export async function saveModeSetting(mode: TalkPiMode, options: ModeSettingsOptions = {}): Promise<void> {
  const env = options.env ?? process.env;
  const filePath = modeFilePath(env);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify({ mode }, null, 2)}\n`, "utf8");
}
