export type UnifiedMenuAction = "status" | "voice-language" | "mode" | "silence-detection" | "mute" | "unmute" | "close";

export function buildUnifiedMenuOptions(isMuted: boolean): string[] {
  return ["Status", "Voice Language", "Mode", "Silence detection", isMuted ? "Unmute" : "Mute", "Close"];
}

export function parseUnifiedMenuAction(choice: string | undefined, isMuted: boolean): UnifiedMenuAction {
  const normalized = String(choice ?? "").trim().toLowerCase();
  if (normalized === "status") return "status";
  if (normalized === "voice language" || normalized === "voice-language") return "voice-language";
  if (normalized === "mode") return "mode";
  if (normalized === "silence detection" || normalized === "silence-detection") return "silence-detection";
  if (normalized === "close" || normalized === "escape") return "close";
  if (normalized === "mute" && !isMuted) return "mute";
  if (normalized === "unmute" && isMuted) return "unmute";
  if (normalized === "mute extension" && !isMuted) return "mute";
  if (normalized === "unmute extension" && isMuted) return "unmute";
  return "close";
}
