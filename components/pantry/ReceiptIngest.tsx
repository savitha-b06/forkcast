"use client";

import { useRef, useState } from "react";
import { postJSON } from "@/lib/api";
import { addDaysISO } from "@/lib/dates";
import { useStore } from "@/lib/store";
import type { Category, ParsedReceiptRow } from "@/lib/types";
import { ErrorBox, SectionHeading, Spinner } from "../ui";

const CATEGORIES: Category[] = ["protein", "produce", "dairy", "grain", "pantry", "frozen", "condiment", "other"];

type ReviewRow = ParsedReceiptRow & { include: boolean };

/** Downscale + JPEG-encode an image file so it stays well under API limits. */
async function fileToBase64Jpeg(file: File): Promise<{ base64: string; mediaType: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Couldn't read that file."));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("That file doesn't look like an image."));
    i.src = dataUrl;
  });
  const MAX = 1600;
  const scale = Math.min(1, MAX / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't process the image.");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const jpeg = canvas.toDataURL("image/jpeg", 0.85);
  return { base64: jpeg.split(",")[1], mediaType: "image/jpeg" };
}

export default function ReceiptIngest() {
  const addItems = useStore((s) => s.addItems);
  const [tab, setTab] = useState<"paste" | "photo">("paste");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const [showSkipped, setShowSkipped] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmedCount, setConfirmedCount] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastRequest = useRef<{ body: unknown } | null>(null);

  const parse = async (body: unknown) => {
    lastRequest.current = { body };
    setLoading(true);
    setError(null);
    setConfirmedCount(null);
    try {
      const { rows: parsed } = await postJSON<{ rows: ParsedReceiptRow[] }>("/api/receipt", body);
      if (parsed.length === 0) {
        setError("No line items found in that receipt. Try pasting more of the email, or a clearer photo.");
        return;
      }
      setRows(parsed.map((r) => ({ ...r, include: r.isFood })));
      setShowSkipped(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Receipt parsing failed.");
    } finally {
      setLoading(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setLoading(true);
    try {
      const { base64, mediaType } = await fileToBase64Jpeg(file);
      await parse({ imageBase64: base64, imageMediaType: mediaType });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that image.");
      setLoading(false);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const updateRow = (index: number, patch: Partial<ReviewRow>) => {
    setRows((rs) => rs!.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const confirm = async () => {
    if (!rows) return;
    const included = rows.filter((r) => r.include && r.name.trim());
    setConfirming(true);
    try {
      await addItems(
        included.map((r) => ({
          name: r.name.trim(),
          expiry: addDaysISO(r.shelfLifeDays),
          expirySource: "ai_default" as const,
          category: r.category,
          quantity: r.quantity ?? undefined,
          estCost: r.estCost ?? undefined,
        }))
      );
      setRows(null);
      setText("");
      setConfirmedCount(included.length);
    } finally {
      setConfirming(false);
    }
  };

  // ---------- Review screen (shared by paste + photo) ----------
  if (rows) {
    const food = rows.filter((r) => r.isFood);
    const skipped = rows.filter((r) => !r.isFood);
    const includedCount = rows.filter((r) => r.include && r.name.trim()).length;
    return (
      <section>
        <SectionHeading>Review before adding</SectionHeading>
        <div className="card p-3">
          <p className="mb-2 text-[12px] text-ink/55">
            Fix anything that looks off. <span className="rounded bg-caution/15 px-1 font-bold text-caution">Highlighted</span> rows
            are low-confidence guesses. Nothing is saved until you confirm.
          </p>
          <ul className="space-y-2">
            {rows.map((row, i) =>
              row.isFood ? (
                <li
                  key={i}
                  className={`rounded-xl border-2 p-2.5 ${
                    row.confidence < 0.7 ? "border-caution/60 bg-caution/8" : "border-ink/10"
                  } ${!row.include ? "opacity-45" : ""}`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={row.include}
                      onChange={(e) => updateRow(i, { include: e.target.checked })}
                      aria-label={`Include ${row.name}`}
                      className="h-5 w-5 shrink-0 accent-[#16A34A]"
                    />
                    <input
                      className="input !min-h-10 flex-1 text-sm font-bold"
                      value={row.name}
                      onChange={(e) => updateRow(i, { name: e.target.value })}
                      aria-label="Item name"
                    />
                  </div>
                  <div className="mt-2 flex gap-2 pl-7">
                    <select
                      className="input !min-h-10 flex-1 text-[13px]"
                      value={row.category}
                      onChange={(e) => updateRow(i, { category: e.target.value as Category })}
                      aria-label="Category"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <div className="relative w-20">
                      <input
                        className="input !min-h-10 w-full pr-5 text-[13px]"
                        type="number"
                        min={1}
                        value={row.shelfLifeDays}
                        onChange={(e) => updateRow(i, { shelfLifeDays: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                        aria-label="Shelf life in days"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-ink/40">d</span>
                    </div>
                    <div className="relative w-24">
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[13px] font-bold text-ink/40">$</span>
                      <input
                        className="input !min-h-10 w-full pl-6 text-[13px]"
                        type="number"
                        min={0}
                        step="0.01"
                        value={row.estCost ?? ""}
                        onChange={(e) =>
                          updateRow(i, { estCost: e.target.value === "" ? null : Math.max(0, parseFloat(e.target.value)) })
                        }
                        aria-label="Estimated cost"
                      />
                    </div>
                  </div>
                </li>
              ) : null
            )}
          </ul>

          {skipped.length > 0 ? (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setShowSkipped((v) => !v)}
                className="text-[13px] font-bold text-ink/50 underline underline-offset-2"
              >
                {skipped.length} non-food item{skipped.length > 1 ? "s" : ""} skipped {showSkipped ? "▴" : "▾"}
              </button>
              {showSkipped ? (
                <ul className="mt-1 space-y-0.5 pl-1 text-[12px] text-ink/45">
                  {skipped.map((r, i) => (
                    <li key={i}>· {r.name}{r.estCost != null ? ` — $${r.estCost.toFixed(2)}` : ""}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => setRows(null)} disabled={confirming} className="btn-outline flex-1">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={confirming || includedCount === 0}
              className="btn-green flex-1"
            >
              {confirming ? <Spinner /> : null}
              Add {includedCount} item{includedCount !== 1 ? "s" : ""}
            </button>
          </div>
          {food.length === 0 ? (
            <p className="mt-2 text-center text-[12px] text-ink/50">No food items detected on this receipt.</p>
          ) : null}
        </div>
      </section>
    );
  }

  // ---------- Input screen ----------
  return (
    <section>
      <SectionHeading>Import a receipt</SectionHeading>
      <div className="card p-4">
        <div className="mb-3 flex rounded-xl border-2 border-ink/15 p-1">
          {(["paste", "photo"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => { setTab(t); setError(null); }}
              className={`min-h-10 flex-1 rounded-lg text-sm font-black ${
                tab === t ? "bg-ink text-white" : "text-ink/50"
              }`}
            >
              {t === "paste" ? "Paste email" : "Upload photo"}
            </button>
          ))}
        </div>

        {tab === "paste" ? (
          <>
            <textarea
              className="input min-h-36 py-2.5 text-sm"
              placeholder="Paste your Instacart / H-E-B / Amazon Fresh email receipt here…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Receipt text"
            />
            <button
              type="button"
              onClick={() => void parse({ text })}
              disabled={loading || text.trim().length < 10}
              className="btn-primary mt-2 w-full"
            >
              {loading ? <Spinner /> : null}
              {loading ? "Reading receipt…" : "Parse receipt"}
            </button>
          </>
        ) : (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void onFile(e.target.files?.[0])}
              aria-label="Receipt photo"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={loading}
              className="flex min-h-28 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-ink/25 text-sm font-bold text-ink/55 active:bg-ink/5"
            >
              {loading ? (
                <><Spinner className="h-5 w-5" /> Reading receipt…</>
              ) : (
                <>
                  <span className="text-2xl">📄</span>
                  Choose a receipt photo
                  <span className="text-[11px] font-normal text-ink/40">From your camera roll or files</span>
                </>
              )}
            </button>
          </>
        )}

        {error ? (
          <div className="mt-3">
            <ErrorBox
              message={error}
              onRetry={() => {
                if (lastRequest.current) void parse(lastRequest.current.body);
                else setError(null);
              }}
              retrying={loading}
            />
          </div>
        ) : null}

        {confirmedCount != null ? (
          <p className="mt-3 rounded-xl bg-fresh/10 px-3 py-2 text-sm font-bold text-fresh">
            ✓ Added {confirmedCount} item{confirmedCount !== 1 ? "s" : ""} to your pantry.
          </p>
        ) : null}
      </div>
    </section>
  );
}
