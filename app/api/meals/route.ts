import { NextResponse } from "next/server";
import { SONNET, callJSON, errorResponse } from "@/lib/server/ai";
import type { EaterProfile, Meal, OptimizationMode } from "@/lib/types";

type PantryEntry = { name: string; daysToExpiry: number; quantity?: string; category?: string };

type MealsRequest = {
  pantry: PantryEntry[];
  mustUse: string[];
  budget: { caloriesLeft: number; proteinLeftG: number; fiberLeftG?: number } | null;
  mode: OptimizationMode;
  profile: EaterProfile | null;
};

const MODE_INSTRUCTIONS: Record<OptimizationMode, string> = {
  balanced_cut: "Balanced cut: satisfying meals modestly under the remaining calories, decent protein and fiber.",
  max_protein: "Max protein: maximize protein per calorie; every meal should be protein-forward.",
  more_fiber: "More fiber: prioritize fiber-rich combinations (beans, produce, whole grains).",
  fastest: "Fastest: minimize active cooking time; aim for meals under 15 minutes.",
};

const SYSTEM = `You are Forkcast's meal engine. You design realistic single-person meals from what is actually in the user's kitchen, prioritizing items that expire soonest so nothing gets wasted.

Hard rules:
- Return EXACTLY 3 meals.
- Only use pantry items from the provided list (plus universal staples: salt, pepper, oil, water, basic dried spices).
- Every "must use" item MUST appear in at least one meal's uses[].
- "uses" entries must be the pantry item names EXACTLY as given.
- If a macro budget is given, each meal must fit within the remaining calories and be reasonable for remaining protein.
- steps: 3-6 short imperative steps.
- whyThisMeal: ONE sentence explicitly referencing expiry urgency, the macro budget, and/or the eater profile (e.g. "Uses your spinach before it turns tomorrow and hits 42g protein toward your 90g gap.").
- Estimate calories/protein/fiber honestly from the quantities implied.

Respond with ONLY valid JSON, no markdown fences:
{"meals": [{"name": string, "minutes": integer, "calories": integer, "protein_g": integer, "fiber_g": integer, "uses": [string], "steps": [string], "whyThisMeal": string}]}`;

function validateMeals(parsed: unknown): { meals: Meal[] } {
  const p = parsed as { meals?: unknown };
  if (!Array.isArray(p.meals) || p.meals.length !== 3) {
    throw new Error("Expected exactly 3 meals");
  }
  const meals: Meal[] = p.meals.map((raw) => {
    const m = raw as Record<string, unknown>;
    if (!m.name || !Array.isArray(m.uses) || !Array.isArray(m.steps) || !m.whyThisMeal) {
      throw new Error("Meal missing required fields");
    }
    const num = (v: unknown, fallback = 0) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : fallback);
    return {
      name: String(m.name),
      minutes: num(m.minutes, 20),
      calories: num(m.calories),
      protein_g: num(m.protein_g),
      fiber_g: num(m.fiber_g),
      uses: (m.uses as unknown[]).map(String),
      steps: (m.steps as unknown[]).map(String),
      whyThisMeal: String(m.whyThisMeal),
    };
  });
  return { meals };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as MealsRequest;
    if (!Array.isArray(body.pantry) || body.pantry.length === 0) {
      return NextResponse.json({ error: "Pantry is empty — add some items first" }, { status: 400 });
    }

    const pantryLines = body.pantry
      .map(
        (p) =>
          `- ${p.name}${p.quantity ? ` (${p.quantity})` : ""}${p.category ? ` [${p.category}]` : ""} — ${
            p.daysToExpiry <= 0 ? "EXPIRES TODAY" : `${p.daysToExpiry} days to expiry`
          }`
      )
      .join("\n");

    const profileBlock = body.profile
      ? `EATER PROFILE (what we've learned about this user — let it shape choices and mention it in whyThisMeal when relevant):
- Tastes: ${body.profile.tastePrefs}
- Effort pattern: ${body.profile.effortPattern}
- Consumption velocity: ${body.profile.consumptionVelocity}
- Macro patterns: ${body.profile.macroPatterns}
- Waste risks: ${body.profile.wasteRisks}`
      : "EATER PROFILE: none yet (new user).";

    const budgetBlock = body.budget
      ? `REMAINING MACRO BUDGET TODAY: ${body.budget.caloriesLeft} kcal, ${body.budget.proteinLeftG}g protein${
          body.budget.fiberLeftG != null ? `, ${body.budget.fiberLeftG}g fiber` : ""
        }. Each meal must fit within the remaining calories.`
      : "REMAINING MACRO BUDGET TODAY: not set — aim for a sensible single meal (500-800 kcal, protein-forward).";

    const mustUseBlock =
      body.mustUse.length > 0
        ? `MUST-USE ITEMS (each must appear in at least one meal): ${body.mustUse.join(", ")}`
        : "MUST-USE ITEMS: none — prioritize whatever expires soonest.";

    const userContent = `PANTRY (sorted by urgency):
${pantryLines}

${mustUseBlock}

${budgetBlock}

OPTIMIZATION MODE: ${MODE_INSTRUCTIONS[body.mode] ?? MODE_INSTRUCTIONS.balanced_cut}

${profileBlock}

Generate exactly 3 meals.`;

    const result = await callJSON({
      model: SONNET,
      system: SYSTEM,
      userContent,
      maxTokens: 3000,
      validate: validateMeals,
    });

    return NextResponse.json(result);
  } catch (err) {
    const { message, status } = errorResponse(err);
    return NextResponse.json({ error: message }, { status });
  }
}
