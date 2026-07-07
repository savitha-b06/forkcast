"use client";

import AddItemForm from "@/components/pantry/AddItemForm";
import PantryList from "@/components/pantry/PantryList";
import ReceiptIngest from "@/components/pantry/ReceiptIngest";
import UpcLookup from "@/components/pantry/UpcLookup";
import { SectionHeading } from "@/components/ui";
import { useStore } from "@/lib/store";

export default function PantryPage() {
  const seeded = useStore((s) => s.seeded);
  const items = useStore((s) => s.items);
  const loadSeed = useStore((s) => s.loadSeed);
  const active = items.filter((i) => i.status === "active");

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-black tracking-tight">Pantry</h1>
        <p className="text-sm font-bold text-ink/50">Everything in your kitchen, soonest-to-expire first.</p>
      </header>

      <section>
        <SectionHeading>Add an item</SectionHeading>
        <AddItemForm />
        {active.length === 0 && !seeded ? (
          <button type="button" onClick={() => void loadSeed()} className="btn-outline mt-2 w-full">
            Load sample pantry (12 items)
          </button>
        ) : null}
      </section>

      <PantryList />

      <ReceiptIngest />

      <UpcLookup />
    </div>
  );
}
