import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type SilenceSettings = {
  silenceMs: number;
  threshold: number;
};

export type SilenceSettingsOptions = {
  env?: NodeJS.ProcessEnv;
};

const DEFAULTS: SilenceSettings = {
  silenceMs: 1000,
  threshold: 400,
};

function settingsFilePath(env: NodeJS.ProcessEnv): string {
  return env.TALK_PI_SILENCE_PATH?.trim() || path.join(os.homedir(), ".pi", "talk-pi-silence.json");
}

export async function loadSilenceSettings(options: SilenceSettingsOptions = {}): Promise<SilenceSettings> {
  const env = options.env ?? process.env;
  try {
    const raw = await fs.readFile(settingsFilePath(env), "utf8");
    const parsed = JSON.parse(raw) as Partial<SilenceSettings>;
    return {
      silenceMs: typeof parsed.silenceMs === "number" && parsed.silenceMs >= 0 ? parsed.silenceMs : DEFAULTS.silenceMs,
      threshold: typeof parsed.threshold === "number" && parsed.threshold > 0 ? parsed.threshold : DEFAULTS.threshold,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export async function saveSilenceSettings(
  settings: Partial<SilenceSettings>,
  options: SilenceSettingsOptions = {},
): Promise<SilenceSettings> {
  const env = options.env ?? process.env;
  const current = await loadSilenceSettings(options);
  const next: SilenceSettings = {
    silenceMs: typeof settings.silenceMs === "number" && settings.silenceMs >= 0 ? settings.silenceMs : current.silenceMs,
    threshold: typeof settings.threshold === "number" && settings.threshold > 0 ? settings.threshold : current.threshold,
  };

  const filePath = settingsFilePath(env);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}
