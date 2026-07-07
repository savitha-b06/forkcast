"use client";

import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import { maybeAutoDistill } from "@/lib/distill";
import TabNav from "./TabNav";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const hydrated = useStore((s) => s.hydrated);
  const hydrate = useStore((s) => s.hydrate);
  const distillChecked = useRef(false);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (hydrated && !distillChecked.current) {
      distillChecked.current = true;
      void maybeAutoDistill();
    }
  }, [hydrated]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col">
      <main className="flex-1 px-4 pb-28 pt-5">
        {hydrated ? (
          children
        ) : (
          <div className="flex h-64 items-center justify-center text-sm font-bold text-ink/40">
            Loading your kitchen…
          </div>
        )}
      </main>
      <TabNav />
    </div>
  );
}
