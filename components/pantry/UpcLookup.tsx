"use client";

import { useState } from "react";
import { postJSON } from "@/lib/api";
import { addDaysISO } from "@/lib/dates";
import { useStore } from "@/lib/store";
import type { Category } from "@/lib/types";
import { ErrorBox, SectionHeading, Spinner } from "../ui";

type Prefill = { name: string; quantity?: string };

export default function UpcLookup() {
  const addItem = useStore((s) => s.addItem);
  const [upc, setUpc] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [expiry, setExpiry] = useState("");
  const [adding, setAdding] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const lookup = async () => {
    const code = upc.trim().replace(/\D/g, "");
    if (!code) return;
    setLoading(true);
    setError(null);
    setDone(null);
    try {
      const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json`);
      if (!res.ok) throw new Error(`Open Food Facts request failed (${res.status}).`);
      const data = (await res.json()) as {
        status: number;
        product?: { product_name?: string; brands?: string; quantity?: string };
      };
      if (data.status !== 1 || !data.product?.product_name) {
        throw new Error("No product found for that barcode. Try adding it manually above.");
      }
      const brand = data.product.brands?.split(",")[0]?.trim();
      const name = brand && !data.product.product_name.toLowerCase().includes(brand.toLowerCase())
        ? `${brand} ${data.product.product_name}`
        : data.product.product_name;
      setPrefill({ name, quantity: data.product.quantity || undefined });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Barcode lookup failed.");
    } finally {
      setLoading(false);
    }
  };

  const add = async () => {
    if (!prefill) return;
    setAdding(true);
    setError(null);
    try {
      if (expiry) {
        await addItem({ name: prefill.name, expiry, expirySource: "user", quantity: prefill.quantity });
      } else {
        const res = await postJSON<{ shelfLifeDays: number; category: Category }>("/api/shelf-life", {
          name: prefill.name,
        });
        await addItem({
          name: prefill.name,
          expiry: addDaysISO(res.shelfLifeDays),
          expirySource: "ai_default",
          category: res.category,
          quantity: prefill.quantity,
        });
      }
      setDone(prefill.name);
      setPrefill(null);
      setUpc("");
      setExpiry("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add that item.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <section>
      <SectionHeading>Add by barcode number</SectionHeading>
      <div className="card p-4">
        {!prefill ? (
          <>
            <div className="flex gap-2">
              <input
                className="input flex-1"
                inputMode="numeric"
                placeholder="Type the UPC digits (e.g. 038000138416)"
                value={upc}
                onChange={(e) => setUpc(e.target.value)}
                aria-label="UPC barcode number"
              />
              <button type="button" onClick={() => void lookup()} disabled={loading || !upc.trim()} className="btn-primary">
                {loading ? <Spinner /> : "Look up"}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-ink/45">Looks up the Open Food Facts database — no camera needed.</p>
          </>
        ) : (
          <div>
            <p className="text-sm">
              <span className="font-black">{prefill.name}</span>
              {prefill.quantity ? <span className="text-ink/50"> · {prefill.quantity}</span> : null}
            </p>
            <div className="mt-2 flex gap-2">
              <div className="flex-1">
                <input className="input" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} aria-label="Expiry (optional)" />
                <p className="mt-1 text-[11px] text-ink/45">Expiry — blank = AI estimate</p>
              </div>
              <button type="button" onClick={() => void add()} disabled={adding} className="btn-green">
                {adding ? <Spinner /> : "Add"}
              </button>
              <button type="button" onClick={() => setPrefill(null)} disabled={adding} className="btn-ghost">
                ✕
              </button>
            </div>
          </div>
        )}
        {error ? (
          <div className="mt-3">
            <ErrorBox message={error} onRetry={() => void (prefill ? add() : lookup())} retrying={loading || adding} />
          </div>
        ) : null}
        {done ? (
          <p className="mt-3 rounded-xl bg-fresh/10 px-3 py-2 text-sm font-bold text-fresh">✓ Added {done}.</p>
        ) : null}
      </div>
    </section>
  );
}
