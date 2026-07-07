"use client";

import { useState } from "react";
import { postJSON } from "@/lib/api";
import { addDaysISO } from "@/lib/dates";
import { useStore } from "@/lib/store";
import type { Category } from "@/lib/types";
import { ErrorBox, Spinner } from "../ui";

export default function AddItemForm() {
  const addItem = useStore((s) => s.addItem);
  const profile = useStore((s) => s.profile);
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState("");
  const [quantity, setQuantity] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || loading) return;
    setError(null);

    if (expiry) {
      await addItem({ name: trimmed, expiry, expirySource: "user", quantity: quantity.trim() || undefined });
      setName("");
      setExpiry("");
      setQuantity("");
      return;
    }

    // No expiry given — ask the AI for a sensible default shelf life,
    // preferring a learned prior from the eater profile if we have one.
    setLoading(true);
    try {
      const learned = profile?.shelfLifePriors?.[trimmed.toLowerCase()];
      let days: number;
      let category: Category | undefined;
      let source: "ai_default" | "learned";
      if (learned && learned > 0) {
        days = Math.round(learned);
        source = "learned";
      } else {
        const res = await postJSON<{ shelfLifeDays: number; category: Category }>("/api/shelf-life", {
          name: trimmed,
        });
        days = res.shelfLifeDays;
        category = res.category;
        source = "ai_default";
      }
      await addItem({
        name: trimmed,
        expiry: addDaysISO(days),
        expirySource: source,
        category,
        quantity: quantity.trim() || undefined,
      });
      setName("");
      setQuantity("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't estimate a shelf life.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="card p-4">
      <div className="flex flex-col gap-2">
        <input
          className="input"
          placeholder="Item name (e.g. baby spinach)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Item name"
        />
        <div className="flex gap-2">
          <div className="flex-1">
            <input
              className="input"
              type="date"
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              aria-label="Expiry date (optional)"
            />
            <p className="mt-1 text-[11px] text-ink/45">Expiry — leave blank and AI estimates it</p>
          </div>
          <div className="flex-1">
            <input
              className="input"
              placeholder="Qty (optional)"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              aria-label="Quantity (optional)"
            />
          </div>
        </div>
        <button type="submit" disabled={!name.trim() || loading} className="btn-primary w-full">
          {loading ? <Spinner /> : null}
          {loading ? "Estimating shelf life…" : "Add to pantry"}
        </button>
      </div>
      {error ? (
        <div className="mt-3">
          <ErrorBox message={error} onRetry={() => void submit()} retrying={loading} />
          <p className="mt-1 text-[11px] text-ink/50">Or pick an expiry date above to add it without AI.</p>
        </div>
      ) : null}
    </form>
  );
}
