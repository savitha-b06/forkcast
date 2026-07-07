export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function addDaysISO(days: number, from?: string): string {
  const d = from ? new Date(from + "T12:00:00") : new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

/** Whole days from today until the given ISO date (negative = past). */
export function daysUntil(isoDate: string): number {
  const target = new Date(isoDate.slice(0, 10) + "T12:00:00").getTime();
  const now = new Date(todayISO() + "T12:00:00").getTime();
  return Math.round((target - now) / 86_400_000);
}

/** Whole days between two ISO timestamps/dates. */
export function daysBetween(fromISO: string, toISO: string): number {
  const a = new Date(fromISO.slice(0, 10) + "T12:00:00").getTime();
  const b = new Date(toISO.slice(0, 10) + "T12:00:00").getTime();
  return Math.round((b - a) / 86_400_000);
}

export type FreshnessLevel = "expired" | "urgent" | "soon" | "fresh";

export function freshnessLevel(daysLeft: number): FreshnessLevel {
  if (daysLeft <= 0) return "expired";
  if (daysLeft <= 2) return "urgent";
  if (daysLeft <= 5) return "soon";
  return "fresh";
}

export function freshnessLabel(daysLeft: number): string {
  if (daysLeft < 0) return `${-daysLeft}d past`;
  if (daysLeft === 0) return "today";
  return `${daysLeft}d left`;
}
