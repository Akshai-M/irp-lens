import Link from "next/link";
import { ArrowRight, CircleDashed } from "lucide-react";
import { LoomPlayer } from "@/components/loom-player";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { LoomItem, LoomResultStatus } from "@/lib/loom";
import { cn } from "@/lib/utils";

export function resultVariant(status: LoomResultStatus): "default" | "secondary" | "destructive" {
  if (status === "Cleared") return "default";
  if (status === "Borderline") return "secondary";
  return "destructive";
}

/** One card per submitted video. The video plays on the card, and the report opens from it. */
export function LoomCard({ item }: { item: LoomItem }) {
  const report = item.report;
  const title = report?.student.project || "Video interview";

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-3 font-heading text-xl font-semibold">
          {title}
          {report ? (
            <Badge variant={resultVariant(report.result.status)}>{report.result.status}</Badge>
          ) : (
            <Badge variant="outline" className="gap-1.5">
              <CircleDashed aria-hidden className="size-3" />
              Report in progress
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <LoomPlayer embedUrl={item.embedUrl} title={title} />

        {report ? (
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Total score</p>
              <p className="font-mono text-3xl font-semibold">
                {report.result.totalScore}
                <span className="text-lg text-muted-foreground"> / {report.result.maxScore}</span>
              </p>
            </div>
            <p className="text-sm text-muted-foreground">Clearing score: {report.result.clearingScore}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Your feedback report is being prepared. It will appear here once it is ready.
          </p>
        )}

        <Link
          href={`/report/loom/${item.sheetRow}`}
          className={cn(buttonVariants({ size: "lg", variant: report ? "default" : "outline" }), "w-full gap-2")}
        >
          {report ? "View full report" : "Open video"}
          <ArrowRight aria-hidden />
        </Link>
      </CardContent>
    </Card>
  );
}
