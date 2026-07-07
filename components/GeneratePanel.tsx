"use client";

import { useState } from "react";
import { postJSON } from "@/lib/api";
import { daysUntil, todayISO } from "@/lib/dates";
import { useStore } from "@/lib/store";
import type { Item, Meal, OptimizationMode } from "@/lib/types";
import MealCard from "./MealCard";
import UsedUpDialog from "./UsedUpDialog";
import { ErrorBox, SectionHeading, Spinner } from "./ui";

const MODES: { value: OptimizationMode; label: string }[] = [
  { value: "balanced_cut", label: "Balanced cut" },
  { value: "max_protein", label: "Max protein" },
  { value: "more_fiber", label: "More fiber" },
  { value: "fastest", label: "Fastest" },
];

export default function GeneratePanel() {
  const items = useStore((s) => s.items);
  const budgets = useStore((s) => s.budgets);
  const profile = useStore((s) => s.profile);
  const selectedIds = useStore((s) => s.selectedIds);
  const clearSelection = useStore((s) => s.clearSelection);
  const toggleSelect = useStore((s) => s.toggleSelect);
  const lastMealSet = useStore((s) => s.lastMealSet);
  const setMealSet = useStore((s) => s.setMealSet);
  const resolveMeal = useStore((s) => s.resolveMeal);

  const [mode, setMode] = useState<OptimizationMode>("balanced_cut");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usedUpFor, setUsedUpFor] = useState<Item[] | null>(null);

  const active = items.filter((i) => i.status === "active");
  const selected = active.filter((i) => selectedIds.includes(i.id));
  const rescueTargets = active.filter((i) => daysUntil(i.expiry) <= 2 && daysUntil(i.expiry) >= -1);

  const generate = async (mustUseItems: Item[]) => {
    setLoading(true);
    setError(null);
    try {
      const budget = budgets.find((b) => b.date === todayISO()) ?? null;
      const { meals } = await postJSON<{ meals: Meal[] }>("/api/meals", {
        pantry: active.map((i) => ({
          name: i.name,
          daysToExpiry: daysUntil(i.expiry),
          quantity: i.quantity,
          category: i.category,
        })),
        mustUse: mustUseItems.map((i) => i.name),
        budget: budget
          ? { caloriesLeft: budget.caloriesLeft, proteinLeftG: budget.proteinLeftG, fiberLeftG: budget.fiberLeftG }
          : null,
        mode,
        profile,
      });
      await setMealSet({
        id: crypto.randomUUID(),
        generatedAt: new Date().toISOString(),
        mode,
        meals,
        resolved: {},
      });
      clearSelection();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Meal generation failed.");
    } finally {
      setLoading(false);
    }
  };

  const rescue = async () => {
    // One tap: select everything expiring within 2 days, then generate with those.
    if (rescueTargets.length === 0) return;
    clearSelection();
    for (const item of rescueTargets) toggleSelect(item.id);
    await generate(rescueTargets);
  };

  const onCooked = async (index: number) => {
    const meal = lastMealSet?.meals[index];
    if (!meal) return;
    await resolveMeal(index, "cooked");
    const usesLower = meal.uses.map((u) => u.trim().toLowerCase());
    const candidates = useStore
      .getState()
      .items.filter((i) => i.status === "active" && usesLower.includes(i.name.trim().toLowerCase()));
    if (candidates.length > 0) setUsedUpFor(candidates);
  };

  return (
    <section>
      <SectionHeading>Cook something</SectionHeading>
      <div className="card p-4">
        <div className="grid grid-cols-2 gap-2">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => setMode(m.value)}
              className={`btn text-[13px] ${
                mode === m.value ? "bg-ink text-white" : "border-2 border-ink/20 bg-white text-ink/70"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {selected.length > 0 ? (
          <div className="mt-3 rounded-xl bg-fresh/10 px-3 py-2 text-[13px]">
            <span className="font-black text-fresh">Must use: </span>
            {selected.map((i) => i.name).join(", ")}
            <button type="button" onClick={clearSelection} className="ml-2 font-bold text-ink/50 underline">
              clear
            </button>
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => void generate(selected)}
          disabled={loading || active.length === 0}
          className="btn-primary mt-3 w-full text-base"
        >
          {loading ? <Spinner /> : null}
          {loading ? "Thinking about your pantry…" : "Generate 3 meals"}
        </button>

        {rescueTargets.length > 0 && !loading ? (
          <button type="button" onClick={() => void rescue()} className="btn mt-2 w-full bg-risk text-white active:bg-risk/80">
            🚨 Rescue mode — cook the {rescueTargets.length} item{rescueTargets.length > 1 ? "s" : ""} expiring ≤2d
          </button>
        ) : null}

        {active.length === 0 ? (
          <p className="mt-2 text-center text-[13px] text-ink/50">Add pantry items first — then I can cook with them.</p>
        ) : null}

        {error ? (
          <div className="mt-3">
            <ErrorBox message={error} onRetry={() => void generate(selected)} retrying={loading} />
          </div>
        ) : null}
      </div>

      {lastMealSet ? (
        <div className="mt-5 space-y-4">
          <SectionHeading>
            Your 3 meals · {new Date(lastMealSet.generatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
          </SectionHeading>
          {lastMealSet.meals.map((meal, i) => (
            <MealCard
              key={`${lastMealSet.id}-${i}`}
              meal={meal}
              resolved={lastMealSet.resolved[i]}
              onCooked={() => void onCooked(i)}
              onSkipped={() => void resolveMeal(i, "skipped")}
            />
          ))}
        </div>
      ) : null}

      {usedUpFor ? <UsedUpDialog candidates={usedUpFor} onClose={() => setUsedUpFor(null)} /> : null}
    </section>
  );
}
