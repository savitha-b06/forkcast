import { NextResponse } from "next/server";
import { HAIKU, callJSON, errorResponse } from "@/lib/server/ai";
import type { AppEvent } from "@/lib/types";

type DigestRequest = {
  pantry: { name: string; daysToExpiry: number; quantity?: string }[];
  recentEvents: AppEvent[];
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as DigestRequest;
    if (!Array.isArray(body.pantry)) {
      return NextResponse.json({ error: "Missing pantry" }, { status: 400 });
    }

    const pantryLines = body.pantry
      .map((p) => `- ${p.name}${p.quantity ? ` (${p.quantity})` : ""} — ${p.daysToExpiry}d to expiry`)
      .join("\n");
    const eventLines = body.recentEvents
      .filter((e) => ["item_wasted", "item_consumed", "meal_cooked", "meal_skipped"].includes(e.type))
      .map((e) => `${e.timestamp.slice(0, 10)} ${e.type} ${JSON.stringify(e.payload)}`)
      .join("\n");

    const result = await callJSON({
      model: HAIKU,
      system:
        'You write Forkcast\'s weekly kitchen digest: a short, friendly, specific memo. Two sections: "Eat these first this week" (ranked by expiry urgency, with a quick idea each) and "Buy less of" (only items the log shows getting wasted; if none, say so). Max ~120 words total. Respond with ONLY valid JSON, no markdown fences: {"memo": string} where memo uses \\n for line breaks.',
      userContent: `CURRENT PANTRY:\n${pantryLines || "(empty)"}\n\nLAST 4 WEEKS OF ACTIVITY:\n${eventLines || "(no activity yet)"}`,
      maxTokens: 800,
      validate: (parsed) => {
        const p = parsed as { memo?: unknown };
        if (typeof p.memo !== "string" || !p.memo.trim()) throw new Error("Missing memo");
        return { memo: p.memo.trim() };
      },
    });

    return NextResponse.json(result);
  } catch (err) {
    const { message, status } = errorResponse(err);
    return NextResponse.json({ error: message }, { status });
  }
}
