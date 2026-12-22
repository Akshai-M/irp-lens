"use client";

import { useState } from "react";
import { BORDER, GREEN, MUTED, TEXT } from "@/components/report-theme";

/** A week's tasks with a progress bar. Ticking a task updates the count. Ticks are kept for this visit only. */
export function WeekTasks({ tasks }: { tasks: string[] }) {
  const [checked, setChecked] = useState<boolean[]>(() => tasks.map(() => false));
  if (tasks.length === 0) return null;
  const done = checked.filter(Boolean).length;
  const percent = (done / tasks.length) * 100;

  function toggle(index: number) {
    setChecked((previous) => previous.map((value, i) => (i === index ? !value : value)));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: BORDER }} aria-hidden>
          <div className="h-full rounded-full transition-[width]" style={{ width: `${percent}%`, backgroundColor: GREEN }} />
        </div>
        <span className="shrink-0 text-xs" style={{ color: MUTED }}>
          {done} / {tasks.length} done
        </span>
      </div>
      <ul className="space-y-2 text-sm leading-relaxed">
        {tasks.map((task, index) => (
          <li key={index}>
            <label className="flex cursor-pointer gap-2.5">
              <input
                type="checkbox"
                className="mt-1 size-4 shrink-0 cursor-pointer accent-[#0B422F]"
                checked={checked[index] ?? false}
                onChange={() => toggle(index)}
              />
              <span className={checked[index] ? "line-through" : undefined} style={{ color: checked[index] ? MUTED : TEXT }}>
                {task}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
