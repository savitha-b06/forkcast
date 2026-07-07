"use client";

import { postJSON } from "./api";
import { useStore } from "./store";
import type { EaterProfile } from "./types";

/**
 * Run profile distillation: send events since the last profile update plus the
 * current profile to the server, store the rewritten profile.
 * Returns the new profile. Throws on failure (caller handles UI).
 */
export async function runDistillation(): Promise<EaterProfile> {
  const { events, profile, lastDistillAt, setProfile } = useStore.getState();
  const since = lastDistillAt ?? "";
  const newEvents = events.filter(
    (e) => e.type !== "profile_updated" && (!since || e.timestamp > since)
  );
  const { profile: next } = await postJSON<{ profile: EaterProfile }>("/api/distill", {
    events: newEvents,
    profile,
  });
  await setProfile(next);
  return next;
}

/** Auto-run on app open if >20h since last distillation and there's something to learn. */
export async function maybeAutoDistill(): Promise<void> {
  const { events, lastDistillAt } = useStore.getState();
  const meaningful = events.filter((e) => e.type !== "profile_updated");
  if (meaningful.length < 5) return; // nothing to learn yet
  if (lastDistillAt) {
    const hours = (Date.now() - new Date(lastDistillAt).getTime()) / 3_600_000;
    if (hours < 20) return;
    // Skip if no new events since last run.
    if (!meaningful.some((e) => e.timestamp > lastDistillAt)) return;
  }
  try {
    await runDistillation();
  } catch (err) {
    // Auto-run is best-effort; the Profile page has a manual retry.
    console.warn("[forkcast] auto-distillation skipped:", err);
  }
}
