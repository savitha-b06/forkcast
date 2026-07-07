"use client";

import { daysBetween } from "@/lib/dates";
import { useStore } from "@/lib/store";
import { SectionHeading } from "./ui";

export default function StatsDashboard() {
  const events = useStore((s) => s.events);

  const consumed = events.filter((e) => e.type === "item_consumed");
  const wasted = events.filter((e) => e.type === "item_wasted");
  const resolved = consumed.length + wasted.length;

  // "Rescued" = consumed while at risk: within 2 days of (or past) expiry.
  const rescued = consumed.filter((e) => {
    const expiry = String(e.payload?.expiry ?? "");
    const resolvedAt = String(e.payload?.resolvedAt ?? e.timestamp);
    if (!expiry) return false;
    return daysBetween(resolvedAt, expiry) <= 2;
  });
  const moneySaved = rescued.reduce((sum, e) => sum + (Number(e.payload?.estCost) || 0), 0);
  const wasteRate = resolved > 0 ? wasted.length / resolved : null;

  // 4-week trend of weekly waste rate.
  const weeks = [3, 2, 1, 0].map((weeksAgo) => {
    const end = Date.now() - weeksAgo * 7 * 86_400_000;
    const start = end - 7 * 86_400_000;
    const inWeek = (e: { timestamp: string }) => {
      const t = new Date(e.timestamp).getTime();
      return t > start && t <= end;
    };
    const c = consumed.filter(inWeek).length;
    const w = wasted.filter(inWeek).length;
    return { label: weeksAgo === 0 ? "now" : `-${weeksAgo}w`, rate: c + w > 0 ? w / (c + w) : null, total: c + w };
  });

  return (
    <div className="space-y-5">
      <section>
        <SectionHeading>Your impact · all estimates</SectionHeading>
        <div className="grid grid-cols-2 gap-3">
          <StatCard
            value={`$${moneySaved.toFixed(2)}`}
            label="Est. money saved"
            sub="at-risk food eaten before it expired"
            accent="text-fresh"
          />
          <StatCard value={String(rescued.length)} label="Items rescued" sub="eaten within 2 days of expiry" accent="text-fresh" />
          <StatCard
            value={wasteRate == null ? "—" : `${Math.round(wasteRate * 100)}%`}
            label="Waste rate"
            sub={resolved > 0 ? `${wasted.length} tossed of ${resolved} resolved` : "no resolved items yet"}
            accent={wasteRate != null && wasteRate > 0.25 ? "text-risk" : "text-ink"}
          />
          <StatCard value={String(consumed.length)} label="Items eaten" sub="marked “used it”" accent="text-ink" />
        </div>
      </section>

      <section>
        <SectionHeading>Waste rate · last 4 weeks (est.)</SectionHeading>
        <div className="card p-4">
          <div className="flex h-32 items-end justify-around gap-3">
            {weeks.map((w) => (
              <div key={w.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[11px] font-black tabular-nums text-ink/70">
                  {w.rate == null ? "–" : `${Math.round(w.rate * 100)}%`}
                </span>
                <div
                  className={`w-full max-w-12 rounded-t-md ${
                    w.rate == null ? "bg-ink/8" : w.rate > 0.25 ? "bg-risk" : "bg-fresh"
                  }`}
                  style={{ height: `${w.rate == null ? 4 : Math.max(6, w.rate * 100)}%` }}
                />
                <span className="label-heading">{w.label}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 border-t border-ink/10 pt-2 text-[11px] text-ink/45">
            Share of resolved items that got tossed each week. Weeks with no activity show “–”.
          </p>
        </div>
      </section>

      {resolved === 0 ? (
        <p className="card-soft p-4 text-center text-sm text-ink/55">
          Nothing resolved yet. Mark pantry items <span className="font-black text-fresh">Used it</span> or{" "}
          <span className="font-black text-risk">Tossed it</span> and your numbers appear here.
        </p>
      ) : null}
    </div>
  );
}

function StatCard({ value, label, sub, accent }: { value: string; label: string; sub: string; accent: string }) {
  return (
    <div className="card p-4">
      <div className={`text-3xl font-black tabular-nums leading-none ${accent}`}>{value}</div>
      <div className="mt-1.5 text-[13px] font-black">{label}</div>
      <div className="mt-0.5 text-[11px] leading-snug text-ink/45">{sub}</div>
    </div>
  );
}
