"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { daysUntil } from "@/lib/dates";
import { restockForecast, wasteRisk } from "@/lib/prediction";
import { useStore } from "@/lib/store";
import type { Item } from "@/lib/types";
import { FreshnessBadge, SectionHeading } from "../ui";

export default function PantryList() {
  const items = useStore((s) => s.items);
  const events = useStore((s) => s.events);
  const selectedIds = useStore((s) => s.selectedIds);
  const toggleSelect = useStore((s) => s.toggleSelect);
  const clearSelection = useStore((s) => s.clearSelection);
  const router = useRouter();

  const active = items
    .filter((i) => i.status === "active")
    .sort((a, b) => daysUntil(a.expiry) - daysUntil(b.expiry));

  if (active.length === 0) {
    return (
      <div className="card-soft p-6 text-center text-sm font-bold text-ink/50">
        Your pantry is empty. Add an item above, paste a receipt, or load the sample pantry.
      </div>
    );
  }

  const selectedCount = selectedIds.filter((id) => active.some((i) => i.id === id)).length;

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <SectionHeading>
          {active.length} item{active.length !== 1 ? "s" : ""} · soonest first
        </SectionHeading>
        <span className="text-[11px] font-bold text-ink/40">tap to select</span>
      </div>

      <ul className="space-y-2">
        {active.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            selected={selectedIds.includes(item.id)}
            onToggle={() => toggleSelect(item.id)}
            riskPct={Math.round(wasteRisk(item, events) * 100)}
            restock={restockForecast(item.name, events)}
          />
        ))}
      </ul>

      {selectedCount > 0 ? (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 mx-auto w-full max-w-lg px-4 pb-2">
          <div className="card flex items-center justify-between gap-2 bg-white p-2 pl-4">
            <span className="text-sm font-black">{selectedCount} selected</span>
            <div className="flex gap-2">
              <button type="button" onClick={clearSelection} className="btn-ghost !min-h-10 text-xs">
                Clear
              </button>
              <button type="button" onClick={() => router.push("/")} className="btn-green !min-h-10 text-sm">
                Cook with these →
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function ItemRow({
  item,
  selected,
  onToggle,
  riskPct,
  restock,
}: {
  item: Item;
  selected: boolean;
  onToggle: () => void;
  riskPct: number;
  restock: { avgIntervalDays: number; daysUntilNext: number } | null;
}) {
  const resolveItem = useStore((s) => s.resolveItem);
  const removeItemSilently = useStore((s) => s.removeItemSilently);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const days = daysUntil(item.expiry);

  const act = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={`card-soft p-3 ${selected ? "!border-2 !border-fresh bg-fresh/5" : ""}`}>
      <button type="button" onClick={onToggle} className="flex w-full items-start gap-2.5 text-left">
        <span
          aria-label={selected ? `Deselect ${item.name}` : `Select ${item.name} for cooking`}
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-sm ${
            selected ? "border-fresh bg-fresh text-white" : "border-ink/25 bg-white"
          }`}
        >
          {selected ? "✓" : ""}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-[15px] font-black leading-tight">{item.name}</span>
            <FreshnessBadge daysLeft={days} />
            {item.expirySource === "ai_default" ? (
              <span className="rounded bg-ink/8 px-1 text-[10px] font-bold text-ink/50">est.</span>
            ) : null}
            {item.expirySource === "learned" ? (
              <span className="rounded bg-fresh/15 px-1 text-[10px] font-bold text-fresh">learned</span>
            ) : null}
          </span>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-ink/50">
            {item.quantity ? <span>{item.quantity}</span> : null}
            <span title="Estimated waste risk based on category and your history">est. waste risk {riskPct}%</span>
            {restock ? (
              <span title="Based on your average repurchase interval">
                {restock.daysUntilNext <= 0
                  ? "restock likely due"
                  : `restock in ~${Math.round(restock.daysUntilNext)}d`}
              </span>
            ) : null}
          </span>
        </span>
      </button>

      <div className="mt-2 flex items-center justify-end gap-1.5 border-t border-ink/8 pt-2">
        <div className="relative flex w-full items-center justify-end gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void act(() => resolveItem(item.id, "consumed"))}
            className="btn !min-h-10 flex-1 bg-fresh/12 text-[12px] text-fresh"
          >
            Used it
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void act(() => resolveItem(item.id, "wasted"))}
            className="btn !min-h-10 flex-1 bg-risk/12 text-[12px] text-risk"
          >
            Tossed it
          </button>
          <button
            type="button"
            aria-label="More options"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-10 w-7 items-center justify-center rounded-lg text-ink/40"
          >
            ⋮
          </button>
          {menuOpen ? (
            <>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
                className="fixed inset-0 z-10 cursor-default"
                tabIndex={-1}
              />
              <div className="absolute right-0 top-10 z-20 w-44 rounded-xl border-2 border-ink bg-white p-1 shadow-lg">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMenuOpen(false);
                    void act(() => removeItemSilently(item.id));
                  }}
                  className="w-full rounded-lg px-3 py-2.5 text-left text-[13px] font-bold text-ink/70 active:bg-ink/5"
                >
                  Added by mistake — remove without logging
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </li>
  );
}
