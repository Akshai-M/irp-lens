"use client";

import { CircleDotDashed, Eye, RefreshCw } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { logActiveTime, logReportEvent } from "@/app/actions/activity";
import type { RefetchResult } from "@/app/actions/report";
import { DownloadMarkdownButton } from "@/components/download-markdown-button";
import { FeedbackReport } from "@/components/feedback-report";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { MUTED, NEEDS_WORK, PARTLY, STRONG } from "@/components/report-theme";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Attempt } from "@/lib/attempts";
import { pickBest, sortLatestFirst } from "@/lib/attempts";
import type { TrackId } from "@/lib/config";

type View = "latest" | "best" | "history";

function cacheKey(trackId: TrackId): string {
  return `irp-report-${trackId}`;
}

/** Keeps a copy of this track's attempts in the browser. Storage can be blocked, so every access is guarded. */
function saveToCache(trackId: TrackId, attempts: Attempt[]): string | null {
  const savedAt = new Date().toISOString();
  try {
    localStorage.setItem(cacheKey(trackId), JSON.stringify({ savedAt, attempts }));
    return savedAt;
  } catch {
    return null;
  }
}

function formatSavedAt(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

/** Result as coloured text, as in the history table. */
function ResultText({ clearance }: { clearance: string }) {
  if (!clearance) return <span style={{ color: MUTED }}>—</span>;
  const key = clearance.toLowerCase();
  const color = key === "cleared" ? STRONG : key === "borderline" ? PARTLY : NEEDS_WORK;
  return (
    <span className="font-medium" style={{ color }}>
      {clearance}
    </span>
  );
}

/** How often the tab reports that it is still being read. */
const HEARTBEAT_MS = 30_000;

export function TrackReport({
  trackId,
  initialAttempts,
  refetch,
  viewId,
}: {
  trackId: TrackId;
  initialAttempts: Attempt[];
  /** Student view only. Admins search again to see the latest data. */
  refetch?: () => Promise<RefetchResult>;
  /** Set only for students. Enables activity tracking for this report view. */
  viewId?: string;
}) {
  const [attempts, setAttempts] = useState(() => sortLatestFirst(initialAttempts));
  const [view, setView] = useState<View>("latest");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // First load: keep a copy in local storage.
  useEffect(() => {
    saveToCache(trackId, initialAttempts);
  }, [trackId, initialAttempts]);

  // Time on report: add HEARTBEAT_MS of active time while the tab is visible.
  useEffect(() => {
    if (!viewId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void logActiveTime(viewId, HEARTBEAT_MS / 1000);
    }, HEARTBEAT_MS);
    return () => window.clearInterval(timer);
  }, [viewId]);

  const latest = attempts[0] ?? null;
  const best = pickBest(attempts);
  const selected = attempts.find((attempt) => attempt.key === selectedId) ?? null;
  const shown: Attempt | null = view === "latest" ? latest : view === "best" ? best : selected;

  function handleRefetch() {
    if (!refetch) return;
    setError(null);
    startTransition(async () => {
      const result = await refetch();
      if (result.record) {
        const fresh = sortLatestFirst(result.record[trackId]);
        setAttempts(fresh);
        setSavedAt(saveToCache(trackId, fresh));
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Tabs value={view} onValueChange={(next) => setView(next as View)}>
          <TabsList>
            <TabsTrigger value="latest">Latest</TabsTrigger>
            <TabsTrigger value="best">Best</TabsTrigger>
            <TabsTrigger value="history">History ({attempts.length})</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex w-full flex-wrap items-center gap-3 sm:ml-auto sm:w-auto sm:justify-end">
          {savedAt ? (
            <span className="w-full text-sm text-foreground/70 sm:w-auto">Last updated {formatSavedAt(savedAt)}</span>
          ) : null}
          {refetch ? (
            <Button type="button" variant="outline" size="sm" className="gap-2" onClick={handleRefetch} disabled={pending}>
              {pending ? (
                <CircleDotDashed aria-hidden className="animate-spin" />
              ) : (
                <RefreshCw aria-hidden />
              )}
              {pending ? "Refetching" : "Refetch"}
            </Button>
          ) : null}
          {shown ? (
            <DownloadMarkdownButton
              report={shown.report}
              onDownload={viewId ? () => void logReportEvent({ kind: "DOWNLOAD", trackId, attemptId: shown.id }) : undefined}
            />
          ) : null}
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {view === "latest" && latest ? <FeedbackReport report={latest.report} /> : null}

      {view === "best" ? (
        best ? (
          <>
            <Alert>
              <AlertDescription>
                Best score: <span className="font-medium">{best.scoreLabel}</span> from the interview on {best.dateLabel}.
              </AlertDescription>
            </Alert>
            <FeedbackReport report={best.report} />
          </>
        ) : (
          <Alert>
            <AlertDescription>No scored attempt is available yet.</AlertDescription>
          </Alert>
        )
      ) : null}

      {view === "history" ? (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-5 w-16 text-[11px] uppercase tracking-[0.14em]">#</TableHead>
                  <TableHead className="px-5 text-[11px] uppercase tracking-[0.14em]">Date</TableHead>
                  <TableHead className="px-5 text-[11px] uppercase tracking-[0.14em]">Status</TableHead>
                  <TableHead className="px-5 text-[11px] uppercase tracking-[0.14em]">Score</TableHead>
                  <TableHead className="px-5 text-[11px] uppercase tracking-[0.14em]">Result</TableHead>
                  <TableHead className="px-5 text-right text-[11px] uppercase tracking-[0.14em]">
                    <span className="sr-only">View</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attempts.map((attempt, index) => {
                  const isSelected = attempt.key === selectedId;
                  const isBest = best?.key === attempt.key;
                  return (
                    <TableRow key={attempt.key} data-state={isSelected ? "selected" : undefined}>
                      <TableCell className="px-5 font-mono text-muted-foreground">{attempts.length - index}</TableCell>
                      <TableCell className="px-5">
                        <span className="inline-flex flex-wrap items-center gap-2">
                          {attempt.dateLabel}
                          {isBest ? (
                            <span
                              className="rounded-md px-2 py-0.5 text-xs font-medium"
                              style={{ color: STRONG, backgroundColor: `${STRONG}1A` }}
                            >
                              Best
                            </span>
                          ) : null}
                        </span>
                      </TableCell>
                      <TableCell className="px-5">{attempt.score === null ? "Pending" : "Completed"}</TableCell>
                      <TableCell className="px-5 font-semibold">
                        {attempt.score ?? (attempt.scoreLabel || "—")}
                      </TableCell>
                      <TableCell className="px-5">
                        <ResultText clearance={attempt.clearance} />
                      </TableCell>
                      <TableCell className="px-5 text-right">
                        <Button
                          type="button"
                          variant={isSelected ? "default" : "outline"}
                          size="sm"
                          className="gap-2"
                          onClick={() => {
                            setSelectedId(attempt.key);
                            if (viewId) void logReportEvent({ kind: "ATTEMPT_OPEN", trackId, attemptId: attempt.id });
                          }}
                        >
                          <Eye aria-hidden />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {selected ? (
            <FeedbackReport report={selected.report} />
          ) : (
            <p className="text-sm text-muted-foreground">Select View on any attempt to open its full report.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
