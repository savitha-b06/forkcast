"use client";

import Link from "next/link";
import BudgetCard from "@/components/BudgetCard";
import GeneratePanel from "@/components/GeneratePanel";
import { FreshnessBadge, SectionHeading } from "@/components/ui";
import { daysUntil } from "@/lib/dates";
import { useStore } from "@/lib/store";

export default function TodayPage() {
  const items = useStore((s) => s.items);
  const seeded = useStore((s) => s.seeded);
  const loadSeed = useStore((s) => s.loadSeed);
  const selectedIds = useStore((s) => s.selectedIds);
  const toggleSelect = useStore((s) => s.toggleSelect);

  const active = items.filter((i) => i.status === "active");
  const expiring = active
    .filter((i) => daysUntil(i.expiry) <= 5)
    .sort((a, b) => daysUntil(a.expiry) - daysUntil(b.expiry));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-black tracking-tight">Forkcast</h1>
        <p className="text-sm font-bold text-ink/50">Eat what you bought. Waste nothing.</p>
      </header>

      {active.length === 0 && !seeded ? (
        <div className="card p-5 text-center">
          <p className="text-lg font-black">Nothing in your kitchen yet</p>
          <p className="mt-1 text-sm text-ink/55">Load a realistic sample pantry to see how everything works.</p>
          <button type="button" onClick={() => void loadSeed()} className="btn-green mt-3 w-full">
            Load sample pantry
          </button>
          <Link href="/pantry" className="btn-ghost mt-1 w-full">
            or add your own items →
          </Link>
        </div>
      ) : null}

      <BudgetCard />

      {expiring.length > 0 ? (
        <section>
          <SectionHeading>Expiring soon · tap to cook with it</SectionHeading>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {expiring.map((item) => {
              const selected = selectedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleSelect(item.id)}
                  className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-bold ${
                    selected ? "border-fresh bg-fresh/10" : "border-ink/15 bg-white"
                  }`}
                >
                  {selected ? <span className="text-fresh">✓</span> : null}
                  {item.name}
                  <FreshnessBadge daysLeft={daysUntil(item.expiry)} />
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <GeneratePanel />
    </div>
  );
}
