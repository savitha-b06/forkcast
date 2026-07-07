"use client";

import { create } from "zustand";
import { db } from "./db";
import { todayISO } from "./dates";
import { buildSeedItems } from "./seed";
import type {
  AppEvent,
  DailyBudget,
  EaterProfile,
  EventType,
  GeneratedMealSet,
  Item,
  Meal,
} from "./types";

export type NewItemInput = {
  name: string;
  expiry: string;
  expirySource: Item["expirySource"];
  category?: Item["category"];
  quantity?: string;
  estCost?: number;
};

type AppState = {
  hydrated: boolean;
  items: Item[];
  events: AppEvent[];
  budgets: DailyBudget[];
  profile: EaterProfile | null;
  lastMealSet: GeneratedMealSet | null;
  lastDistillAt: string | null;
  seeded: boolean;
  selectedIds: string[];

  hydrate: () => Promise<void>;
  logEvent: (type: EventType, payload: Record<string, unknown>) => Promise<AppEvent>;
  addItem: (input: NewItemInput) => Promise<Item>;
  addItems: (inputs: NewItemInput[]) => Promise<void>;
  resolveItem: (id: string, outcome: "consumed" | "wasted") => Promise<void>;
  removeItemSilently: (id: string) => Promise<void>;
  setBudget: (b: Omit<DailyBudget, "source">) => Promise<void>;
  deductBudget: (meal: Meal) => Promise<void>;
  setMealSet: (set: GeneratedMealSet) => Promise<void>;
  resolveMeal: (index: number, outcome: "cooked" | "skipped") => Promise<void>;
  setProfile: (p: EaterProfile) => Promise<void>;
  applyLearnedShelfLives: (priors: Record<string, number>) => Promise<void>;
  loadSeed: () => Promise<void>;
  toggleSelect: (id: string) => void;
  clearSelection: () => void;
};

export const useStore = create<AppState>((set, get) => ({
  hydrated: false,
  items: [],
  events: [],
  budgets: [],
  profile: null,
  lastMealSet: null,
  lastDistillAt: null,
  seeded: false,
  selectedIds: [],

  hydrate: async () => {
    if (get().hydrated) return;
    const data = await db.loadAll();
    set({
      hydrated: true,
      items: data.items,
      events: data.events.sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
      budgets: data.budgets,
      profile: data.profile ?? null,
      lastMealSet: data.lastMealSet ?? null,
      lastDistillAt: data.lastDistillAt ?? null,
      seeded: data.seeded ?? false,
    });
  },

  logEvent: async (type, payload) => {
    const event: AppEvent = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      type,
      payload,
    };
    await db.addEvent(event);
    set((s) => ({ events: [...s.events, event] }));
    return event;
  },

  addItem: async (input) => {
    const item: Item = {
      id: crypto.randomUUID(),
      name: input.name.trim(),
      category: input.category,
      addedAt: new Date().toISOString(),
      expiry: input.expiry,
      expirySource: input.expirySource,
      quantity: input.quantity || undefined,
      status: "active",
      estCost: input.estCost,
    };
    await db.putItem(item);
    set((s) => ({ items: [...s.items, item] }));
    await get().logEvent("item_added", {
      itemId: item.id,
      name: item.name,
      category: item.category,
      expiry: item.expiry,
      expirySource: item.expirySource,
      estCost: item.estCost,
    });
    return item;
  },

  addItems: async (inputs) => {
    for (const input of inputs) {
      await get().addItem(input);
    }
  },

  resolveItem: async (id, outcome) => {
    const item = get().items.find((i) => i.id === id);
    if (!item || item.status !== "active") return;
    const updated: Item = {
      ...item,
      status: outcome,
    };
    await db.putItem(updated);
    set((s) => ({
      items: s.items.map((i) => (i.id === id ? updated : i)),
      selectedIds: s.selectedIds.filter((x) => x !== id),
    }));
    await get().logEvent(outcome === "consumed" ? "item_consumed" : "item_wasted", {
      itemId: item.id,
      name: item.name,
      category: item.category,
      addedAt: item.addedAt,
      expiry: item.expiry,
      resolvedAt: new Date().toISOString(),
      estCost: item.estCost,
    });
  },

  removeItemSilently: async (id) => {
    await db.deleteItem(id);
    set((s) => ({
      items: s.items.filter((i) => i.id !== id),
      selectedIds: s.selectedIds.filter((x) => x !== id),
    }));
  },

  setBudget: async (b) => {
    const budget: DailyBudget = { ...b, source: "manual" };
    await db.putBudget(budget);
    set((s) => ({
      budgets: [...s.budgets.filter((x) => x.date !== budget.date), budget],
    }));
    await get().logEvent("budget_set", { ...budget });
  },

  deductBudget: async (meal) => {
    const date = todayISO();
    const current = get().budgets.find((b) => b.date === date);
    if (!current) return;
    const budget: DailyBudget = {
      ...current,
      caloriesLeft: Math.max(0, Math.round(current.caloriesLeft - meal.calories)),
      proteinLeftG: Math.max(0, Math.round(current.proteinLeftG - meal.protein_g)),
      fiberLeftG:
        current.fiberLeftG != null
          ? Math.max(0, Math.round(current.fiberLeftG - meal.fiber_g))
          : undefined,
    };
    await db.putBudget(budget);
    set((s) => ({
      budgets: [...s.budgets.filter((x) => x.date !== date), budget],
    }));
  },

  setMealSet: async (mealSet) => {
    await db.setKv("lastMealSet", mealSet);
    set({ lastMealSet: mealSet });
    await get().logEvent("meal_generated", {
      setId: mealSet.id,
      mode: mealSet.mode,
      meals: mealSet.meals.map((m) => ({
        name: m.name,
        calories: m.calories,
        protein_g: m.protein_g,
        uses: m.uses,
      })),
    });
  },

  resolveMeal: async (index, outcome) => {
    const current = get().lastMealSet;
    if (!current || current.resolved[index]) return;
    const updated: GeneratedMealSet = {
      ...current,
      resolved: { ...current.resolved, [index]: outcome },
    };
    await db.setKv("lastMealSet", updated);
    set({ lastMealSet: updated });
    const meal = current.meals[index];
    await get().logEvent(outcome === "cooked" ? "meal_cooked" : "meal_skipped", {
      setId: current.id,
      mealName: meal.name,
      calories: meal.calories,
      protein_g: meal.protein_g,
      fiber_g: meal.fiber_g,
      minutes: meal.minutes,
      uses: meal.uses,
      mode: current.mode,
    });
    if (outcome === "cooked") {
      await get().deductBudget(meal);
    }
  },

  setProfile: async (p) => {
    await db.setKv("profile", p);
    await db.setKv("lastDistillAt", p.updatedAt);
    set({ profile: p, lastDistillAt: p.updatedAt });
    await get().logEvent("profile_updated", { updatedAt: p.updatedAt });
    await get().applyLearnedShelfLives(p.shelfLifePriors ?? {});
  },

  applyLearnedShelfLives: async (priors) => {
    const entries = Object.entries(priors);
    if (entries.length === 0) return;
    const items = get().items;
    const updates: Item[] = [];
    for (const item of items) {
      if (item.status !== "active" || item.expirySource === "user") continue;
      const learned = priors[item.name.trim().toLowerCase()];
      if (!learned || learned <= 0) continue;
      const added = new Date(item.addedAt);
      added.setDate(added.getDate() + Math.round(learned));
      const newExpiry = added.toISOString().slice(0, 10);
      if (newExpiry !== item.expiry) {
        updates.push({ ...item, expiry: newExpiry, expirySource: "learned" });
      }
    }
    if (updates.length > 0) {
      await db.putItems(updates);
      const byId = new Map(updates.map((u) => [u.id, u]));
      set((s) => ({ items: s.items.map((i) => byId.get(i.id) ?? i) }));
    }
  },

  loadSeed: async () => {
    const seedItems = buildSeedItems();
    await db.putItems(seedItems);
    await db.setKv("seeded", true);
    set((s) => ({ items: [...s.items, ...seedItems], seeded: true }));
    for (const item of seedItems) {
      await get().logEvent("item_added", {
        itemId: item.id,
        name: item.name,
        category: item.category,
        expiry: item.expiry,
        expirySource: item.expirySource,
        estCost: item.estCost,
        seed: true,
      });
    }
  },

  toggleSelect: (id) =>
    set((s) => ({
      selectedIds: s.selectedIds.includes(id)
        ? s.selectedIds.filter((x) => x !== id)
        : [...s.selectedIds, id],
    })),

  clearSelection: () => set({ selectedIds: [] }),
}));
