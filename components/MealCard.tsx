"use client";

import { useState } from "react";
import type { Meal } from "@/lib/types";

export default function MealCard({
  meal,
  resolved,
  onCooked,
  onSkipped,
}: {
  meal: Meal;
  resolved?: "cooked" | "skipped";
  onCooked: () => void;
  onSkipped: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <article className={`card overflow-hidden ${resolved === "skipped" ? "opacity-55" : ""}`}>
      <div className="border-b-2 border-ink px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg font-black leading-tight">{meal.name}</h3>
          <span className="mt-0.5 shrink-0 rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-black text-white tabular-nums">
            {meal.minutes} min
          </span>
        </div>
        <p className="mt-1.5 text-[13px] leading-snug text-ink/70">
          <span className="font-black text-fresh">Why: </span>
          {meal.whyThisMeal}
        </p>
      </div>

      <div className="grid grid-cols-3 divide-x-2 divide-ink border-b-2 border-ink text-center">
        <Macro value={meal.calories} unit="kcal" label="Calories" />
        <Macro value={meal.protein_g} unit="g" label="Protein" />
        <Macro value={meal.fiber_g} unit="g" label="Fiber" />
      </div>

      <div className="px-4 py-3">
        <p className="text-[13px] leading-snug">
          <span className="font-black uppercase tracking-wide text-[11px] text-ink/50">Uses </span>
          {meal.uses.join(" · ")}
        </p>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-1.5 text-[13px] font-bold text-ink/50 underline underline-offset-2"
        >
          {open ? "Hide steps" : `Show ${meal.steps.length} steps`}
        </button>
        {open ? (
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px] leading-snug text-ink/80">
            {meal.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        ) : null}
      </div>

      <div className="flex gap-2 border-t border-ink/10 px-4 py-3">
        {resolved ? (
          <p className={`text-sm font-black ${resolved === "cooked" ? "text-fresh" : "text-ink/45"}`}>
            {resolved === "cooked" ? "✓ You made this" : "Skipped tonight"}
          </p>
        ) : (
          <>
            <button type="button" onClick={onCooked} className="btn-green flex-1">
              I made this
            </button>
            <button type="button" onClick={onSkipped} className="btn-outline flex-1">
              Not tonight
            </button>
          </>
        )}
      </div>
    </article>
  );
}

function Macro({ value, unit, label }: { value: number; unit: string; label: string }) {
  return (
    <div className="py-2">
      <div className="text-xl font-black tabular-nums leading-none">
        {value}
        <span className="text-xs font-bold text-ink/50">{unit}</span>
      </div>
      <div className="label-heading mt-0.5">{label}</div>
    </div>
  );
}
