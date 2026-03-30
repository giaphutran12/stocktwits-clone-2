const DAY_MS = 24 * 60 * 60 * 1000;

export const THIRTY_DAYS_MS = 30 * DAY_MS;

function toTimestamp(value?: Date | string | null): number {
  if (!value) {
    return Number.NaN;
  }

  if (value instanceof Date) {
    return value.getTime();
  }

  return new Date(value).getTime();
}

export function getCooldownRemainingMs(
  lastUpdated?: Date | string | null,
  cooldownMs = THIRTY_DAYS_MS
): number {
  const timestamp = toTimestamp(lastUpdated);

  if (!Number.isFinite(timestamp)) {
    return 0;
  }

  const elapsedMs = Date.now() - timestamp;
  return Math.max(0, cooldownMs - elapsedMs);
}

export function isWithinCooldown(
  lastUpdated?: Date | string | null,
  cooldownMs = THIRTY_DAYS_MS
): boolean {
  return getCooldownRemainingMs(lastUpdated, cooldownMs) > 0;
}

export function formatCooldownRemaining(ms: number): string {
  if (ms <= 0) {
    return "0s";
  }

  const totalSeconds = Math.ceil(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts: string[] = [];

  if (days > 0) {
    parts.push(`${days}d`);
  }

  if (hours > 0 && parts.length < 2) {
    parts.push(`${hours}h`);
  }

  if (minutes > 0 && parts.length < 2) {
    parts.push(`${minutes}m`);
  }

  if (parts.length === 0) {
    parts.push(`${seconds}s`);
  }

  return parts.join(" ");
}
