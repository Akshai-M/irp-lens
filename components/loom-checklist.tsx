"use client";

import { useState } from "react";
import { BORDER, CARD, CARD_BG, GREEN, LABEL, MUTED } from "@/components/report-theme";

/** The recording checklist. Ticking an item updates the count and the progress bar. Ticks are kept for this visit only. */
export function RecordingChecklist({ items }: { items: string[] }) {
  const [checked, setChecked] = useState<boolean[]>(() => items.map(() => false));
  const done = checked.filter(Boolean).length;
  const percent = items.length > 0 ? (done / items.length) * 100 : 0;

  function toggle(index: number) {
    setChecked((previous) => previous.map((value, i) => (i === index ? !value : value)));
  }

  return (
    <section className={`${CARD} space-y-4`} style={{ backgroundColor: CARD_BG, borderColor: BORDER }}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className={LABEL} style={{ color: MUTED }}>Before you record</p>
          <h2 className="font-heading text-xl font-semibold tracking-tight">Recording checklist</h2>
        </div>
        <span className="font-heading text-xl">
          {done}
          <span className="text-sm" style={{ color: MUTED }}> / {items.length}</span>
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: BORDER }} aria-hidden>
        <div className="h-full rounded-full transition-[width]" style={{ width: `${percent}%`, backgroundColor: GREEN }} />
      </div>
      <ul className="space-y-3 text-sm leading-relaxed">
        {items.map((item, index) => (
          <li key={index}>
            <label className="flex cursor-pointer gap-3">
              <input
                type="checkbox"
                className="mt-1 size-4 shrink-0 cursor-pointer accent-[#0B422F]"
                checked={checked[index] ?? false}
                onChange={() => toggle(index)}
              />
              <span className={checked[index] ? "line-through" : undefined} style={checked[index] ? { color: MUTED } : undefined}>
                {item}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
