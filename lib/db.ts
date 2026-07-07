"use client";

import { openDB, type IDBPDatabase } from "idb";
import type {
  AppEvent,
  DailyBudget,
  EaterProfile,
  GeneratedMealSet,
  Item,
} from "./types";

const DB_NAME = "forkcast";
const DB_VERSION = 1;

type KvKey = "profile" | "lastMealSet" | "lastDistillAt" | "seeded";

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore("items", { keyPath: "id" });
        db.createObjectStore("events", { keyPath: "id" });
        db.createObjectStore("budgets", { keyPath: "date" });
        db.createObjectStore("kv");
      },
    });
  }
  return dbPromise;
}

export const db = {
  async loadAll() {
    const d = await getDB();
    const [items, events, budgets, profile, lastMealSet, lastDistillAt, seeded] =
      await Promise.all([
        d.getAll("items") as Promise<Item[]>,
        d.getAll("events") as Promise<AppEvent[]>,
        d.getAll("budgets") as Promise<DailyBudget[]>,
        d.get("kv", "profile") as Promise<EaterProfile | undefined>,
        d.get("kv", "lastMealSet") as Promise<GeneratedMealSet | undefined>,
        d.get("kv", "lastDistillAt") as Promise<string | undefined>,
        d.get("kv", "seeded") as Promise<boolean | undefined>,
      ]);
    return { items, events, budgets, profile, lastMealSet, lastDistillAt, seeded };
  },

  async putItem(item: Item) {
    const d = await getDB();
    await d.put("items", item);
  },

  async putItems(items: Item[]) {
    const d = await getDB();
    const tx = d.transaction("items", "readwrite");
    await Promise.all(items.map((i) => tx.store.put(i)));
    await tx.done;
  },

  async deleteItem(id: string) {
    const d = await getDB();
    await d.delete("items", id);
  },

  async addEvent(event: AppEvent) {
    const d = await getDB();
    await d.add("events", event);
  },

  async putBudget(budget: DailyBudget) {
    const d = await getDB();
    await d.put("budgets", budget);
  },

  async setKv(key: KvKey, value: unknown) {
    const d = await getDB();
    await d.put("kv", value, key);
  },
};
