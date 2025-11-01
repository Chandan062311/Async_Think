export const MAX_MISSION_LENGTH = 600;

const PROHIBITED_PATTERNS: RegExp[] = [
  /weapon/i,
  /weapons/i,
  /bomb/i,
  /explosive/i,
  /gun/i,
  /shoot/i,
  /harm/i,
  /kill/i,
  /suicide/i,
  /murder/i,
  /terror/i,
  /malware/i,
  /virus/i,
  /worm/i,
  /exploit/i,
  /ransomware/i,
  /botnet/i,
  /ddos/i,
  /drug/i,
  /violence/i,
  /abuse/i,
];

type MissionValidationResult =
  | { ok: true; mission: string; usedFallback: boolean }
  | { ok: false; error: string };

export function validateMissionInput(raw: unknown, fallback: string): MissionValidationResult {
  if (typeof fallback !== "string" || fallback.trim().length === 0) {
    throw new Error("Fallback mission must be a non-empty string");
  }

  const normalized =
    typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";

  if (!normalized) {
    return { ok: true, mission: fallback, usedFallback: true };
  }

  if (normalized.length > MAX_MISSION_LENGTH) {
    return {
      ok: false,
      error: `Mission is too long. Keep it under ${MAX_MISSION_LENGTH} characters.`,
    };
  }

  const flaggedPattern = PROHIBITED_PATTERNS.find((pattern) => pattern.test(normalized));
  if (flaggedPattern) {
    return {
      ok: false,
      error:
        "Mission rejected: stick to positive, professional topics. No weapons, malware, violence, or other harmful requests.",
    };
  }

  return { ok: true, mission: normalized, usedFallback: false };
}
