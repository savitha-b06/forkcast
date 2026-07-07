"use client";

import { useState } from "react";
import { runDistillation } from "@/lib/distill";
import { useStore } from "@/lib/store";
import { ErrorBox, SectionHeading, Spinner } from "./ui";

export default function ProfileView() {
  const profile = useStore((s) => s.profile);
  const events = useStore((s) => s.events);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      await runDistillation();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Profile refresh failed.");
    } finally {
      setLoading(false);
    }
  };

  const meaningfulEvents = events.filter((e) => e.type !== "profile_updated").length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black leading-tight">What I’ve learned about how you eat</h1>
          {profile ? (
            <p className="mt-1 text-[12px] text-ink/45">
              Last updated {new Date(profile.updatedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              {" · "}rebuilt from your event history
            </p>
          ) : null}
        </div>
      </div>

      <button type="button" onClick={() => void refresh()} disabled={loading} className="btn-primary w-full">
        {loading ? <Spinner /> : null}
        {loading ? "Studying your kitchen…" : "Refresh my profile"}
      </button>
      <p className="-mt-2 text-[11px] text-ink/45">
        Reads everything logged since the last update ({meaningfulEvents} events total) and rewrites this page. Runs
        automatically about once a day when you open the app.
      </p>

      {error ? <ErrorBox message={error} onRetry={() => void refresh()} retrying={loading} /> : null}

      {!profile ? (
        <div className="card p-6 text-center">
          <p className="text-4xl">🍳</p>
          <p className="mt-2 text-lg font-black">I don’t know you yet.</p>
          <p className="mt-1 text-sm text-ink/55">
            Cook a few meals, resolve some pantry items, and check back — I’ll start noticing patterns.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <ProfileSection title="Tastes" body={profile.tastePrefs} icon="😋" />
          <ProfileSection title="Effort" body={profile.effortPattern} icon="⏱️" />

          <section>
            <SectionHeading>Learned shelf lives</SectionHeading>
            <div className="card p-4">
              {Object.keys(profile.shelfLifePriors).length === 0 ? (
                <p className="text-sm text-ink/55">
                  No corrections yet — as you mark items used or tossed, I learn how long things{" "}
                  <em>really</em> last in your kitchen.
                </p>
              ) : (
                <ul className="divide-y divide-ink/8">
                  {Object.entries(profile.shelfLifePriors).map(([name, days]) => (
                    <li key={name} className="flex items-baseline justify-between gap-2 py-2 first:pt-0 last:pb-0">
                      <span className="text-sm font-bold capitalize">{name}</span>
                      <span className="text-sm tabular-nums text-ink/60">
                        really lasts <span className="font-black text-fresh">~{days}d</span> — adjusted
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <ProfileSection title="Consumption velocity" body={profile.consumptionVelocity} icon="🏃" />
          <ProfileSection title="Macro patterns" body={profile.macroPatterns} icon="🥩" />
          <ProfileSection title="Waste risks" body={profile.wasteRisks} icon="🗑️" />
          {profile.rawNotes ? <ProfileSection title="Other notes" body={profile.rawNotes} icon="📝" /> : null}
        </div>
      )}
    </div>
  );
}

function ProfileSection({ title, body, icon }: { title: string; body: string; icon: string }) {
  return (
    <section>
      <SectionHeading>{title}</SectionHeading>
      <div className="card p-4">
        <p className="text-sm leading-relaxed">
          <span className="mr-1.5">{icon}</span>
          {body || <span className="text-ink/40">Nothing observed yet.</span>}
        </p>
      </div>
    </section>
  );
}
