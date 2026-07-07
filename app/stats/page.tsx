"use client";

import StatsDashboard from "@/components/StatsDashboard";
import WeeklyDigest from "@/components/WeeklyDigest";

export default function StatsPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-black tracking-tight">Stats</h1>
        <p className="text-sm font-bold text-ink/50">What you saved, what you tossed. All estimates.</p>
      </header>
      <StatsDashboard />
      <WeeklyDigest />
    </div>
  );
}
