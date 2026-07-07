import { NextResponse } from "next/server";
import { HAIKU, callJSON, errorResponse } from "@/lib/server/ai";

const CATEGORIES = ["protein", "produce", "dairy", "grain", "pantry", "frozen", "condiment", "other"];

export async function POST(req: Request) {
  try {
    const { name } = (await req.json()) as { name?: string };
    if (!name || typeof name !== "string") {
      return NextResponse.json({ error: "Missing item name" }, { status: 400 });
    }

    const result = await callJSON({
      model: HAIKU,
      system:
        "You estimate realistic refrigerator/pantry shelf life for grocery items as stored by a typical home cook (refrigerated if perishable). Respond with ONLY valid JSON, no markdown fences.",
      userContent: `Item: "${name}"\n\nReturn JSON: {"shelfLifeDays": <integer days from purchase until it should be used>, "category": <one of ${JSON.stringify(CATEGORIES)}>}`,
      maxTokens: 200,
      validate: (parsed) => {
        const p = parsed as { shelfLifeDays?: unknown; category?: unknown };
        const days = Number(p.shelfLifeDays);
        if (!Number.isFinite(days) || days < 1 || days > 3650) {
          throw new Error("shelfLifeDays out of range");
        }
        const category = CATEGORIES.includes(String(p.category)) ? String(p.category) : "other";
        return { shelfLifeDays: Math.round(days), category };
      },
    });

    return NextResponse.json(result);
  } catch (err) {
    const { message, status } = errorResponse(err);
    return NextResponse.json({ error: message }, { status });
  }
}
