import { addDaysISO } from "./dates";
import type { Item } from "./types";

type SeedRow = {
  name: string;
  category: Item["category"];
  daysLeft: number;
  quantity: string;
  estCost: number;
};

const ROWS: SeedRow[] = [
  { name: "Egg whites", category: "protein", daysLeft: 6, quantity: "16 oz carton", estCost: 4.49 },
  { name: "Chipotle chicken breast", category: "protein", daysLeft: 2, quantity: "1.2 lb", estCost: 8.99 },
  { name: "Baby spinach", category: "produce", daysLeft: 1, quantity: "5 oz bag", estCost: 3.29 },
  { name: "Greek yogurt", category: "dairy", daysLeft: 9, quantity: "32 oz tub", estCost: 5.49 },
  { name: "Blueberries", category: "produce", daysLeft: 3, quantity: "1 pint", estCost: 4.99 },
  { name: "Avocado", category: "produce", daysLeft: 2, quantity: "2 count", estCost: 2.5 },
  { name: "Cottage cheese", category: "dairy", daysLeft: 7, quantity: "16 oz", estCost: 3.99 },
  { name: "Corn tortillas", category: "grain", daysLeft: 12, quantity: "12 count", estCost: 2.29 },
  { name: "Jasmine rice", category: "grain", daysLeft: 180, quantity: "2 lb bag", estCost: 4.79 },
  { name: "Canned black beans", category: "pantry", daysLeft: 365, quantity: "15 oz can", estCost: 1.19 },
  { name: "Bell peppers", category: "produce", daysLeft: 4, quantity: "3 count", estCost: 3.49 },
  { name: "Salsa verde", category: "condiment", daysLeft: 21, quantity: "16 oz jar", estCost: 3.79 },
];

export function buildSeedItems(): Item[] {
  const now = new Date().toISOString();
  return ROWS.map((r) => ({
    id: crypto.randomUUID(),
    name: r.name,
    category: r.category,
    addedAt: now,
    expiry: addDaysISO(r.daysLeft),
    expirySource: "ai_default" as const,
    quantity: r.quantity,
    status: "active" as const,
    estCost: r.estCost,
  }));
}
