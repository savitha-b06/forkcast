"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import type { Item } from "@/lib/types";

/**
 * After "I made this": ask which of the meal's pantry items are now fully
 * used up, and mark those consumed.
 */
export default function UsedUpDialog({
  candidates,
  onClose,
}: {
  candidates: Item[];
  onClose: () => void;
}) {
  const resolveItem = useStore((s) => s.resolveItem);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const confirm = async () => {
    setSaving(true);
    try {
      for (const item of candidates) {
        if (checked[item.id]) await resolveItem(item.id, "consumed");
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 sm:items-center" role="dialog" aria-modal="true">
      <div className="card w-full max-w-md bg-white p-4">
        <h3 className="text-lg font-black">Nice. Anything fully used up?</h3>
        <p className="mt-1 text-sm text-ink/60">
          Check what’s gone so your pantry stays honest. Leftovers stay in the pantry.
        </p>
        <div className="mt-3 space-y-2">
          {candidates.map((item) => (
            <label
              key={item.id}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border-2 border-ink/15 px-3 py-2"
            >
              <input
                type="checkbox"
                checked={!!checked[item.id]}
                onChange={(e) => setChecked((c) => ({ ...c, [item.id]: e.target.checked }))}
                className="h-5 w-5 accent-[#16A34A]"
              />
              <span className="text-sm font-bold">
                {item.name}
                {item.quantity ? <span className="ml-1 font-normal text-ink/50">({item.quantity})</span> : null}
              </span>
            </label>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} disabled={saving} className="btn-outline flex-1">
            Nothing used up
          </button>
          <button type="button" onClick={() => void confirm()} disabled={saving} className="btn-green flex-1">
            {saving ? "Saving…" : "Mark used up"}
          </button>
        </div>
      </div>
    </div>
  );
}
