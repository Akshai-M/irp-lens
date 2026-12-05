"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

/** The recording checklist. Ticking an item updates the count and the progress bar. Ticks are kept for this visit only. */
export function RecordingChecklist({ items }: { items: string[] }) {
  const [checked, setChecked] = useState<boolean[]>(() => items.map(() => false));
  const done = checked.filter(Boolean).length;
  const percent = items.length > 0 ? (done / items.length) * 100 : 0;

  function toggle(index: number) {
    setChecked((previous) => previous.map((value, i) => (i === index ? !value : value)));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-3 font-heading text-xl font-semibold">
          Recording checklist
          <span className="font-mono text-sm font-normal text-muted-foreground">
            {done} / {items.length}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress value={percent} />
        <ul className="space-y-3 text-sm leading-relaxed">
          {items.map((item, index) => (
            <li key={index}>
              <label className="flex cursor-pointer gap-3">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 cursor-pointer"
                  checked={checked[index] ?? false}
                  onChange={() => toggle(index)}
                />
                <span className={checked[index] ? "text-muted-foreground line-through" : undefined}>{item}</span>
              </label>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
