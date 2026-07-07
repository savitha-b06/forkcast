export type Category =
  | "protein"
  | "produce"
  | "dairy"
  | "grain"
  | "pantry"
  | "frozen"
  | "condiment"
  | "other";

export type Item = {
  id: string;
  name: string;
  category?: Category;
  addedAt: string; // ISO
  expiry: string; // ISO date
  expirySource: "user" | "ai_default" | "learned";
  quantity?: string; // freeform e.g. "1 lb", "6 eggs"
  status: "active" | "consumed" | "wasted";
  estCost?: number;
};

export type EventType =
  | "item_added"
  | "item_consumed"
  | "item_wasted"
  | "meal_generated"
  | "meal_cooked"
  | "meal_skipped"
  | "budget_set"
  | "profile_updated";

export type AppEvent = {
  // APPEND-ONLY — never mutate or delete
  id: string;
  timestamp: string;
  type: EventType;
  payload: Record<string, unknown>;
};

export type EaterProfile = {
  updatedAt: string;
  tastePrefs: string;
  effortPattern: string;
  shelfLifePriors: Record<string, number>; // learned real days by item name
  consumptionVelocity: string;
  macroPatterns: string;
  wasteRisks: string;
  rawNotes: string;
};

export type DailyBudget = {
  date: string; // YYYY-MM-DD
  caloriesLeft: number;
  proteinLeftG: number;
  fiberLeftG?: number;
  source: "manual";
};

export type Meal = {
  name: string;
  minutes: number;
  calories: number;
  protein_g: number;
  fiber_g: number;
  uses: string[]; // pantry item names
  steps: string[];
  whyThisMeal: string;
};

export type GeneratedMealSet = {
  id: string;
  generatedAt: string;
  mode: OptimizationMode;
  meals: Meal[];
  resolved: Record<number, "cooked" | "skipped">; // meal index -> outcome
};

export type OptimizationMode =
  | "balanced_cut"
  | "max_protein"
  | "more_fiber"
  | "fastest";

export type ParsedReceiptRow = {
  name: string;
  category: Category;
  estCost: number | null;
  shelfLifeDays: number;
  quantity: string | null;
  confidence: number; // 0..1
  isFood: boolean;
};
