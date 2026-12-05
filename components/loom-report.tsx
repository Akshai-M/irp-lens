import type { ReactNode } from "react";
import { Check, CircleAlert, CircleCheck, CircleX, Download, ExternalLink } from "lucide-react";
import { RecordingChecklist } from "@/components/loom-checklist";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { LoomReport, LoomResultStatus, LoomScoreStatus } from "@/lib/loom";
import { timePlanFor } from "@/lib/loom-time-plan";
import { cn } from "@/lib/utils";

const LABEL = "text-xs font-medium uppercase tracking-wider text-muted-foreground";

function percentOf(score: number, max: number): number {
  return max > 0 ? Math.min(100, (score / max) * 100) : 0;
}

function StatusPill({ status }: { status: LoomScoreStatus }) {
  const Icon = status === "Met" ? CircleCheck : status === "Partly met" ? CircleAlert : CircleX;
  const tone =
    status === "Met"
      ? "text-emerald-700 dark:text-emerald-400"
      : status === "Partly met"
        ? "text-amber-700 dark:text-amber-400"
        : "text-red-700 dark:text-red-400";
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-medium", tone)}>
      <Icon aria-hidden className="size-4" />
      {status}
    </span>
  );
}

const RESULT_TONE: Record<LoomResultStatus, { icon: typeof CircleCheck; text: string; bar: string }> = {
  Cleared: {
    icon: CircleCheck,
    text: "text-emerald-700 dark:text-emerald-400",
    bar: "bg-emerald-600 dark:bg-emerald-500",
  },
  Borderline: {
    icon: CircleAlert,
    text: "text-amber-700 dark:text-amber-400",
    bar: "bg-amber-500",
  },
  "Not cleared": {
    icon: CircleX,
    text: "text-red-700 dark:text-red-400",
    bar: "bg-red-600 dark:bg-red-500",
  },
};

function ResultLabel({ status }: { status: LoomResultStatus }) {
  const { icon: Icon, text } = RESULT_TONE[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-medium", text)}>
      <Icon aria-hidden className="size-4" />
      {status}
    </span>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-xl font-semibold">{title}</CardTitle>
        {description ? <CardDescription className="text-base text-foreground/70">{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

/** The full video report. The layout follows the report design: summary, rubric scores, weak areas, checklist and time plan. */
export function LoomReportView({
  report,
  shareUrl,
  downloadHref,
}: {
  report: LoomReport;
  shareUrl: string | null;
  downloadHref: string;
}) {
  const { student, result, summary, redFlags, evaluationFound } = report;
  const plan = timePlanFor(student.project);

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <a
          href={downloadHref}
          download
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2")}
        >
          <Download aria-hidden className="size-4" />
          Download (.md)
        </a>
      </div>

      <Card className="gap-0 py-0">
        <CardContent className="p-5 sm:p-6">
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] md:items-center md:gap-0">
            <div className="min-w-0 space-y-5 md:pr-6">
              {student.project ? <p className="text-sm text-muted-foreground">{student.project}</p> : null}

              <h3 className="font-heading text-3xl font-semibold tracking-tight break-words">
                {student.name || "Your video"}
              </h3>

              <div className="grid gap-6 border-t pt-5 sm:grid-cols-2">
                <div className="min-w-0 space-y-1">
                  <p className={LABEL}>User ID</p>
                  {student.academyUserId ? (
                    <p className="font-mono text-xs break-all">{student.academyUserId}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground">Not stated</p>
                  )}
                </div>

                {shareUrl ? (
                  <div className="min-w-0 space-y-1">
                    <p className={LABEL}>Reviewed submission</p>
                    <a
                      href={shareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 underline-offset-4 hover:underline dark:text-blue-400"
                    >
                      Watch Loom video
                      <ExternalLink aria-hidden className="size-3" />
                    </a>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="min-w-0 space-y-3 border-t pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-6">
              {evaluationFound ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <p className={LABEL}>Total Score</p>
                    <ResultLabel status={result.status} />
                  </div>
                  <p className="font-mono text-4xl font-semibold">
                    {result.totalScore}
                    <span className="text-lg text-muted-foreground"> / {result.maxScore}</span>
                  </p>
                  <div
                    role="meter"
                    aria-label="Total score"
                    aria-valuemin={0}
                    aria-valuemax={result.maxScore}
                    aria-valuenow={result.totalScore}
                    className="h-2 w-full overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className={cn("h-full rounded-full", RESULT_TONE[result.status].bar)}
                      style={{ width: `${percentOf(result.totalScore, result.maxScore)}%` }}
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <p className={LABEL}>Total Score</p>
                  <p className="text-2xl font-semibold text-amber-700 dark:text-amber-400">Evaluation not found</p>
                  <p className="text-sm text-muted-foreground">No marks are shown for this video.</p>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {summary.overallFeedback || summary.strengths.length > 0 ? (
        <div className="grid gap-6 md:grid-cols-2">
          {summary.overallFeedback ? (
            <Section title="Overall feedback">
              <p className="text-sm leading-relaxed">{summary.overallFeedback}</p>
            </Section>
          ) : null}
          {summary.strengths.length > 0 ? (
            <Section title="Strengths">
              <ul className="space-y-3 text-sm leading-relaxed">
                {summary.strengths.map((item, index) => (
                  <li key={index} className="flex gap-2.5">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      ) : null}

      {redFlags.length > 0 ? (
        <Section title="Red flags" description={`${redFlags.length} to address`}>
          <ul className="space-y-3 text-sm leading-relaxed">
            {redFlags.map((item, index) => (
              <li key={index} className="space-y-1 rounded-lg border p-4">
                <p className="font-medium">{item.flag}</p>
                {item.explanation ? <p>{item.explanation}</p> : null}
                {item.action ? <p className="text-muted-foreground">What to do: {item.action}</p> : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {evaluationFound && report.scores.length > 0 ? (
        <Section title="Rubric scores" description={`${report.scores.length} criteria`}>
          <ul className="divide-y">
            {report.scores.map((item) => (
              <li
                key={item.key}
                className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_9rem_4.5rem_8.5rem] sm:items-center sm:gap-4"
              >
                <p className="text-sm font-medium">{item.label}</p>
                <Progress value={percentOf(item.score, item.max)} className="h-1.5" />
                <p className="font-mono text-sm sm:text-right">
                  {item.score} / {item.max}
                </p>
                <div className="sm:text-right">
                  <StatusPill status={item.status} />
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {evaluationFound && report.weakAreas.length > 0 ? (
        <div className="space-y-6">
          <div className="space-y-1">
            <h3 className="font-heading text-xl font-semibold">Weak areas and how to fix</h3>
            <p className="text-base text-foreground/70">Ordered by priority.</p>
          </div>
          {report.weakAreas.map((area) => (
            <div key={area.key} className="space-y-4 rounded-lg border p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                <p className="text-sm">
                  <span className={LABEL}>Priority {area.priority}</span>
                  <span className="text-muted-foreground"> · </span>
                  <span className="font-medium">{area.label}</span>
                </p>
                <span className="font-mono text-sm">
                  {area.score} / {area.max}
                </span>
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-2">
                  <p className={LABEL}>Issue</p>
                  <p className="text-sm leading-relaxed">{area.issue}</p>
                </div>
                {area.howToFix.length > 0 ? (
                  <div className="space-y-2">
                    <p className={LABEL}>How to fix</p>
                    <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
                      {area.howToFix.map((step, index) => (
                        <li key={index}>{step}</li>
                      ))}
                    </ol>
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        {report.recordingChecklist.length > 0 ? <RecordingChecklist items={report.recordingChecklist} /> : null}

        {plan ? (
          <Section title="Suggested time plan" description={`${plan.length} segments`}>
            <ul className="divide-y">
              {plan.map((row) => (
                <li key={row.time} className="grid grid-cols-[6.5rem_1fr] gap-4 py-2.5 text-sm">
                  <span className="font-mono">{row.time}</span>
                  <span>{row.segment}</span>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
      </div>
    </div>
  );
}
