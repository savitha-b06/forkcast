import { NextResponse } from "next/server";
import { HAIKU, callJSON, errorResponse } from "@/lib/server/ai";
import type { AppEvent, EaterProfile } from "@/lib/types";

type DistillRequest = {
  events: AppEvent[]; // events since last profile update
  profile: EaterProfile | null;
};

const SYSTEM = `You are Forkcast's profile distiller. You read a user's kitchen event log (items added/consumed/wasted, meals cooked/skipped, budgets set) plus their existing profile, and rewrite the profile so future meal generation gets smarter.

Guidance:
- shelfLifePriors: keys are LOWERCASE item names. For items that were consumed or wasted, compute observed real shelf life = days between addedAt and resolvedAt (from event payloads). If an item was wasted before its stated expiry, its real shelf life is SHORTER than assumed — record the observed days. Only include items with actual observations. Carry forward existing priors unless new evidence updates them.
- tastePrefs: infer from cooked vs skipped meals (cuisines, ingredients, flavors they accept or dodge). Be specific.
- effortPattern: infer from minutes of cooked vs skipped meals and time-of-day patterns.
- consumptionVelocity: how fast they actually go through categories (e.g. "finishes produce in ~3 days, dairy lingers").
- macroPatterns: budgets they set and how meals scored against them.
- wasteRisks: what they demonstrably waste (names, categories) and why it likely happens.
- rawNotes: anything observed that doesn't fit above, kept short.
- Write in second person ("you"), concrete and evidence-based. If there is little data, say what little you know honestly — do not invent behavior.

Respond with ONLY valid JSON, no markdown fences:
{"tastePrefs": string, "effortPattern": string, "shelfLifePriors": {<lowercase item name>: <number days>}, "consumptionVelocity": string, "macroPatterns": string, "wasteRisks": string, "rawNotes": string}`;

function validateProfile(parsed: unknown): Omit<EaterProfile, "updatedAt"> {
  const p = parsed as Record<string, unknown>;
  const str = (v: unknown) => String(v ?? "").trim();
  for (const key of ["tastePrefs", "effortPattern", "consumptionVelocity", "macroPatterns", "wasteRisks"]) {
    if (typeof p[key] !== "string") throw new Error(`Missing profile field: ${key}`);
  }
  const priors: Record<string, number> = {};
  if (p.shelfLifePriors && typeof p.shelfLifePriors === "object") {
    for (const [k, v] of Object.entries(p.shelfLifePriors as Record<string, unknown>)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0 && n < 3650) priors[k.toLowerCase().trim()] = Math.round(n * 10) / 10;
    }
  }
  return {
    tastePrefs: str(p.tastePrefs),
    effortPattern: str(p.effortPattern),
    shelfLifePriors: priors,
    consumptionVelocity: str(p.consumptionVelocity),
    macroPatterns: str(p.macroPatterns),
    wasteRisks: str(p.wasteRisks),
    rawNotes: str(p.rawNotes),
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as DistillRequest;
    if (!Array.isArray(body.events)) {
      return NextResponse.json({ error: "Missing events" }, { status: 400 });
    }

    const eventLines = body.events
      .map((e) => `${e.timestamp} ${e.type} ${JSON.stringify(e.payload)}`)
      .join("\n");

    const userContent = `EXISTING PROFILE:
${body.profile ? JSON.stringify(body.profile, null, 2) : "(none — first distillation)"}

NEW EVENTS SINCE LAST UPDATE (${body.events.length}):
${eventLines || "(no new events)"}

Rewrite the full profile now.`;

    const result = await callJSON({
      model: HAIKU,
      system: SYSTEM,
      userContent,
      maxTokens: 2048,
      validate: validateProfile,
    });

    const profile: EaterProfile = { ...result, updatedAt: new Date().toISOString() };
    return NextResponse.json({ profile });
  } catch (err) {
    const { message, status } = errorResponse(err);
    return NextResponse.json({ error: message }, { status });
  }
}
