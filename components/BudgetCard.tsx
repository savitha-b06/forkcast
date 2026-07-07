"use client";

import { useState } from "react";
import { todayISO } from "@/lib/dates";
import { useStore } from "@/lib/store";
import { SectionHeading } from "./ui";

const PRESETS = [
  { label: "Full day", calories: 2000, protein: 150, fiber: 30 },
  { label: "Dinner only", calories: 750, protein: 55, fiber: 12 },
];

export default function BudgetCard() {
  const budgets = useStore((s) => s.budgets);
  const setBudget = useStore((s) => s.setBudget);
  const today = todayISO();
  const budget = budgets.find((b) => b.date === today);

  const [editing, setEditing] = useState(false);
  const [cal, setCal] = useState("");
  const [protein, setProtein] = useState("");
  const [fiber, setFiber] = useState("");
  const [saving, setSaving] = useState(false);

  const applyPreset = async (p: (typeof PRESETS)[number]) => {
    setSaving(true);
    try {
      await setBudget({ date: today, caloriesLeft: p.calories, proteinLeftG: p.protein, fiberLeftG: p.fiber });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const saveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = parseInt(cal, 10);
    const p = parseInt(protein, 10);
    if (!Number.isFinite(c) || !Number.isFinite(p) || c < 0 || p < 0) return;
    const f = parseInt(fiber, 10);
    setSaving(true);
    try {
      await setBudget({
        date: today,
        caloriesLeft: c,
        proteinLeftG: p,
        fiberLeftG: Number.isFinite(f) && f >= 0 ? f : undefined,
      });
      setEditing(false);
      setCal("");
      setProtein("");
      setFiber("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <SectionHeading>What’s left today?</SectionHeading>
      <div className="card p-4">
        {budget && !editing ? (
          <>
            <div className="flex items-end justify-between gap-2">
              <Stat value={budget.caloriesLeft} unit="kcal" label="calories" />
              <Stat value={budget.proteinLeftG} unit="g" label="protein" />
              {budget.fiberLeftG != null ? <Stat value={budget.fiberLeftG} unit="g" label="fiber" /> : null}
              <button type="button" onClick={() => setEditing(true)} className="btn-ghost !min-h-10 !px-2 text-xs">
                Edit
              </button>
            </div>
            <p className="mt-3 border-t border-ink/10 pt-2 text-[11px] leading-snug text-ink/45">
              Manual entry for now — deducted automatically when you cook. Cronometer / MyFitnessPal sync is coming
              later.
            </p>
          </>
        ) : (
          <div>
            {!budget ? (
              <p className="mb-3 text-sm font-bold text-ink/70">
                Set what you have left to eat today, and meals will be built to fit it.
              </p>
            ) : null}
            <div className="flex gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={saving}
                  onClick={() => void applyPreset(p)}
                  className="btn-outline flex-1 text-sm"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <form onSubmit={saveManual} className="mt-3 flex items-end gap-2">
              <div className="flex-1">
                <label htmlFor="bud-cal" className="label-heading">kcal</label>
                <input id="bud-cal" className="input mt-1" type="number" inputMode="numeric" min={0} placeholder="1800" value={cal} onChange={(e) => setCal(e.target.value)} />
              </div>
              <div className="flex-1">
                <label htmlFor="bud-pro" className="label-heading">protein g</label>
                <input id="bud-pro" className="input mt-1" type="number" inputMode="numeric" min={0} placeholder="140" value={protein} onChange={(e) => setProtein(e.target.value)} />
              </div>
              <div className="flex-1">
                <label htmlFor="bud-fib" className="label-heading">fiber g</label>
                <input id="bud-fib" className="input mt-1" type="number" inputMode="numeric" min={0} placeholder="25" value={fiber} onChange={(e) => setFiber(e.target.value)} />
              </div>
              <button type="submit" disabled={saving || !cal || !protein} className="btn-primary">
                Set
              </button>
            </form>
            {editing ? (
              <button type="button" onClick={() => setEditing(false)} className="btn-ghost mt-2 !min-h-10 text-xs">
                Cancel
              </button>
            ) : (
              <p className="mt-3 text-[11px] leading-snug text-ink/45">
                Manual entry for now — Cronometer / MyFitnessPal sync is coming later.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function Stat({ value, unit, label }: { value: number; unit: string; label: string }) {
  return (
    <div>
      <div className="text-3xl font-black leading-none tabular-nums">
        {value.toLocaleString()}
        <span className="ml-0.5 text-sm font-bold text-ink/50">{unit}</span>
      </div>
      <div className="label-heading mt-1">{label}</div>
    </div>
  );
}
