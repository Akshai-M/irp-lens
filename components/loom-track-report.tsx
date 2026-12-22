"use client";

import Link from "next/link";
import { ArrowRight, Eye } from "lucide-react";
import { useState } from "react";
import { LoomReportView } from "@/components/loom-report";
import { STRONG, NEEDS_WORK, PARTLY, MUTED } from "@/components/report-theme";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { LoomItem } from "@/lib/loom";
import { cn } from "@/lib/utils";

type View = "latest" | "best" | "history";

/** Newest video first. Sheet rows are added in order, so a higher row is a later video. */
function newestFirst(items: LoomItem[]): LoomItem[] {
  return [...items].sort((a, b) => b.sheetRow - a.sheetRow);
}

/** The totalScore of a video with a found evaluation, or null. */
function scoreOf(item: LoomItem): number | null {
  return item.report?.evaluationFound ? item.report.result.totalScore : null;
}

function resultOf(item: LoomItem): string {
  if (item.report) return item.report.evaluationFound ? item.report.result.status : "";
  return item.resultOnly ?? "";
}

function statusOf(item: LoomItem): string {
  if (item.report) return item.report.evaluationFound ? "Completed" : "Evaluation not found";
  return item.resultOnly ? "Completed" : "Pending";
}

/** The sheet's last_updated, shown as a date when it can be read, otherwise as it was written. */
function dateLabelOf(item: LoomItem): string {
  const raw = item.report?.student.lastUpdated ?? "";
  if (!raw) return "—";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

/** Result as coloured text, as in the track history table. */
function ResultText({ result }: { result: string }) {
  if (!result) return <span style={{ color: MUTED }}>—</span>;
  const key = result.toLowerCase();
  const color = key === "cleared" ? STRONG : key === "borderline" ? PARTLY : NEEDS_WORK;
  return (
    <span className="font-medium" style={{ color }}>
      {result}
    </span>
  );
}

/** Latest, Best and History for a student's video interviews. Same layout as the track report. */
export function LoomTrackReport({
  items,
  downloadHrefs,
}: {
  items: LoomItem[];
  /** The Markdown download link for each video, keyed by sheet row. Built on the server. */
  downloadHrefs: Record<number, string>;
}) {
  const sorted = newestFirst(items);
  const [view, setView] = useState<View>("latest");
  const [selectedRow, setSelectedRow] = useState<number | null>(null);

  const latest = sorted[0] ?? null;
  const best = sorted.reduce<LoomItem | null>((top, item) => {
    const score = scoreOf(item);
    if (score === null) return top;
    if (top === null || score > (scoreOf(top) ?? -Infinity)) return item;
    return top;
  }, null);
  const selected = sorted.find((item) => item.sheetRow === selectedRow) ?? null;
  const shown: LoomItem | null = view === "latest" ? latest : view === "best" ? best : selected;

  function renderVideo(item: LoomItem) {
    if (item.report) {
      return (
        <LoomReportView
          report={item.report}
          shareUrl={item.shareUrl}
          downloadHref={downloadHrefs[item.sheetRow] ?? ""}
        />
      );
    }
    if (item.resultOnly) {
      return (
        <Alert>
          <AlertTitle>{item.resultOnly}</AlertTitle>
        </Alert>
      );
    }
    return (
      <Alert>
        <AlertTitle>The report is being prepared</AlertTitle>
        <AlertDescription>It will appear here once it is ready.</AlertDescription>
      </Alert>
    );
  }

  if (!latest) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Tabs value={view} onValueChange={(next) => setView(next as View)}>
          <TabsList>
            <TabsTrigger value="latest">Latest</TabsTrigger>
            <TabsTrigger value="best">Best</TabsTrigger>
            <TabsTrigger value="history">History ({items.length})</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {view === "latest" && shown ? renderVideo(shown) : null}

      {view === "best" ? (
        best ? (
          <>
            <Alert>
              <AlertDescription>
                Best score: <span className="font-medium">{scoreOf(best)} / {best.report?.result.maxScore}</span> from the
                video on {dateLabelOf(best)}.
              </AlertDescription>
            </Alert>
            {renderVideo(best)}
          </>
        ) : (
          <Alert>
            <AlertDescription>No scored video is available yet.</AlertDescription>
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
                {sorted.map((item, index) => {
                  const isSelected = item.sheetRow === selectedRow;
                  const isBest = best?.sheetRow === item.sheetRow;
                  const score = scoreOf(item);
                  return (
                    <TableRow key={item.sheetRow} data-state={isSelected ? "selected" : undefined}>
                      <TableCell className="px-5 font-mono text-muted-foreground">{sorted.length - index}</TableCell>
                      <TableCell className="px-5">
                        <span className="inline-flex flex-wrap items-center gap-2">
                          {dateLabelOf(item)}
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
                      <TableCell className="px-5">{statusOf(item)}</TableCell>
                      <TableCell className="px-5 font-semibold">{score ?? "—"}</TableCell>
                      <TableCell className="px-5">
                        <ResultText result={resultOf(item)} />
                      </TableCell>
                      <TableCell className="px-5 text-right">
                        <Button
                          type="button"
                          variant={isSelected ? "default" : "outline"}
                          size="sm"
                          className="gap-2"
                          disabled={!item.report}
                          onClick={() => setSelectedRow(item.sheetRow)}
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

          {selected?.report ? (
            renderVideo(selected)
          ) : (
            <p className="text-sm text-muted-foreground">Select View on any video to open its full report.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** One card for all video interviews on the student's list. Links to the full Latest, Best and History view. */
export function LoomSummaryCard({ items, href }: { items: LoomItem[]; href: string }) {
  const sorted = newestFirst(items);
  const latest = sorted[0];
  if (!latest) return null;
  const score = scoreOf(latest);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-3 font-heading text-xl font-semibold">
          Video interviews
          <Badge variant="secondary">
            {items.length} {items.length === 1 ? "video" : "videos"}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Latest score</p>
          {score !== null && latest.report ? (
            <p className="font-mono text-3xl font-semibold">
              {score}
              <span className="text-lg text-muted-foreground"> / {latest.report.result.maxScore}</span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">{statusOf(latest)}</p>
          )}
        </div>
        <Link href={href} className={cn(buttonVariants({ size: "lg", variant: "default" }), "w-full gap-2")}>
          View reports
          <ArrowRight aria-hidden />
        </Link>
      </CardContent>
    </Card>
  );
}
