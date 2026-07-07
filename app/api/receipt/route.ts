import { NextResponse } from "next/server";
import { HAIKU, callJSON, errorResponse } from "@/lib/server/ai";
import type { ParsedReceiptRow } from "@/lib/types";

const CATEGORIES = ["protein", "produce", "dairy", "grain", "pantry", "frozen", "condiment", "other"];

const SYSTEM = `You parse grocery receipts (Instacart/H-E-B/Amazon Fresh emails, or photos of paper receipts) into structured line items.

Rules:
- Handle multi-line item names, "quantity x price" lines, and store-brand abbreviations (e.g. "HEB OVN RSTD TRKY BRST" = "H-E-B Oven Roasted Turkey Breast"). Expand abbreviations into clean human-readable names.
- Mark non-food lines (bags, tax, tips, fees, subtotals, household goods, toiletries) with "isFood": false.
- estCost is the price actually paid for that line in dollars (number), or null if not visible.
- shelfLifeDays: realistic days from purchase until it should be used, assuming normal home storage (fridge for perishables).
- confidence: 0 to 1 — how sure you are about the name + price extraction for that row. Use < 0.7 when the text is ambiguous or partially cut off.
- quantity: freeform like "2 lb" or "6 count", or null.

Respond with ONLY valid JSON, no markdown fences:
{"rows": [{"name": string, "category": one of ${JSON.stringify(CATEGORIES)}, "estCost": number|null, "shelfLifeDays": integer, "quantity": string|null, "confidence": number, "isFood": boolean}]}`;

function validateRows(parsed: unknown): { rows: ParsedReceiptRow[] } {
  const p = parsed as { rows?: unknown };
  if (!Array.isArray(p.rows)) throw new Error("Missing rows array");
  const rows: ParsedReceiptRow[] = p.rows.map((raw) => {
    const r = raw as Record<string, unknown>;
    const name = String(r.name ?? "").trim();
    if (!name) throw new Error("Row missing name");
    const days = Number(r.shelfLifeDays);
    const cost = r.estCost == null ? null : Number(r.estCost);
    const conf = Number(r.confidence);
    return {
      name,
      category: (CATEGORIES.includes(String(r.category)) ? String(r.category) : "other") as ParsedReceiptRow["category"],
      estCost: cost != null && Number.isFinite(cost) ? Math.round(cost * 100) / 100 : null,
      shelfLifeDays: Number.isFinite(days) ? Math.min(3650, Math.max(1, Math.round(days))) : 7,
      quantity: r.quantity ? String(r.quantity) : null,
      confidence: Number.isFinite(conf) ? Math.min(1, Math.max(0, conf)) : 0.5,
      isFood: Boolean(r.isFood),
    };
  });
  return { rows };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      text?: string;
      imageBase64?: string;
      imageMediaType?: string;
    };

    if (!body.text && !body.imageBase64) {
      return NextResponse.json({ error: "Provide receipt text or an image" }, { status: 400 });
    }

    const userContent = body.imageBase64
      ? [
          {
            type: "image" as const,
            source: {
              type: "base64" as const,
              media_type: (body.imageMediaType ?? "image/jpeg") as
                | "image/jpeg"
                | "image/png"
                | "image/gif"
                | "image/webp",
              data: body.imageBase64,
            },
          },
          { type: "text" as const, text: "Parse this receipt photo into line items." },
        ]
      : `Parse this receipt into line items:\n\n${body.text}`;

    const result = await callJSON({
      model: HAIKU,
      system: SYSTEM,
      userContent,
      maxTokens: 4096,
      validate: validateRows,
    });

    return NextResponse.json(result);
  } catch (err) {
    const { message, status } = errorResponse(err);
    return NextResponse.json({ error: message }, { status });
  }
}
