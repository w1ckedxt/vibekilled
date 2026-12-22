/** Format milliseconds remaining as a compact countdown, e.g. "3h 12m 04s". */
export function formatCountdown(ms: number): string {
  if (ms <= 0) return "00s";
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0) return `${h}h ${pad(m)}m ${pad(sec)}s`;
  if (m > 0) return `${m}m ${pad(sec)}s`;
  return `${pad(sec)}s`;
}

/** Human duration from minutes, e.g. "2h 15m" / "45m". Fallback for unknown. */
export function durLabel(minutes?: number): string {
  if (!minutes) return "a while";
  if (minutes >= 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${minutes}m`;
}

/** Short relative label like "2m ago" / "just now". */
export function timeAgo(at: number, now: number): string {
  const s = Math.max(0, Math.floor((now - at) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return `${h}h ago`;
}

/** Calendar-day key in the visitor's local timezone. `getTimezoneOffset()` is
 * UTC-minus-local, so subtracting it turns the instant into local wall time. */
export function localDayKey(at: number, timezoneOffsetMinutes = 0): string {
  const safeOffset = Number.isFinite(timezoneOffsetMinutes)
    ? Math.max(-840, Math.min(840, Math.round(timezoneOffsetMinutes)))
    : 0;
  return new Date(at - safeOffset * 60_000).toISOString().slice(0, 10);
}

/** Whole calendar days between two YYYY-MM-DD keys. */
export function calendarDayDiff(later: string, earlier: string): number {
  const diff = Date.parse(later) - Date.parse(earlier);
  return Number.isFinite(diff) ? Math.round(diff / 86_400_000) : Number.POSITIVE_INFINITY;
}
