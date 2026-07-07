import type { AppEvent, Category, Item } from "./types";

// Base waste rates per category (honest priors, pure stats — no ML).
const CATEGORY_BASE_RISK: Record<Category, number> = {
  produce: 0.35,
  dairy: 0.2,
  protein: 0.15,
  grain: 0.08,
  frozen: 0.05,
  pantry: 0.05,
  condiment: 0.05,
  other: 0.15,
};

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Per-item waste risk: category base rate adjusted by that item name's
 * observed consumed-vs-wasted history in the event log.
 */
export function wasteRisk(item: Item, events: AppEvent[]): number {
  const base = CATEGORY_BASE_RISK[item.category ?? "other"];
  const name = norm(item.name);
  let consumed = 0;
  let wasted = 0;
  for (const e of events) {
    const evName = norm(String(e.payload?.name ?? ""));
    if (evName !== name) continue;
    if (e.type === "item_consumed") consumed++;
    if (e.type === "item_wasted") wasted++;
  }
  const n = consumed + wasted;
  if (n === 0) return base;
  const observed = wasted / n;
  // Blend prior with observation, weighting observation by sample size.
  const w = n / (n + 3);
  return base * (1 - w) + observed * w;
}

/**
 * Restock forecast: average interval in days between item_added events for
 * the same item name. Needs at least 2 additions. Returns estimated days
 * until the next purchase (negative = overdue), or null if not recurring.
 */
export function restockForecast(
  name: string,
  events: AppEvent[]
): { avgIntervalDays: number; daysUntilNext: number } | null {
  const n = norm(name);
  const added = events
    .filter((e) => e.type === "item_added" && norm(String(e.payload?.name ?? "")) === n)
    .map((e) => new Date(e.timestamp).getTime())
    .sort((a, b) => a - b);
  if (added.length < 2) return null;
  const intervals: number[] = [];
  for (let i = 1; i < added.length; i++) intervals.push(added[i] - added[i - 1]);
  const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const avgIntervalDays = avgMs / 86_400_000;
  const last = added[added.length - 1];
  const daysUntilNext = (last + avgMs - Date.now()) / 86_400_000;
  return {
    avgIntervalDays: Math.round(avgIntervalDays * 10) / 10,
    daysUntilNext: Math.round(daysUntilNext * 10) / 10,
  };
}
