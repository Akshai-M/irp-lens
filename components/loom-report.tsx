import type { ReactNode } from "react";
import { resultVariant } from "@/components/loom-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { LoomReport, LoomScoreStatus } from "@/lib/loom";

function scoreVariant(status: LoomScoreStatus): "default" | "secondary" | "destructive" {
  if (status === "Met") return "default";
  if (status === "Partly met") return "secondary";
  return "destructive";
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

/** The full video report: result, summary, scores, areas to work on, red flags and the recording checklist. */
export function LoomReportView({ report }: { report: LoomReport }) {
  const { student, result, summary } = report;
  const percent = result.maxScore > 0 ? Math.min(100, (result.totalScore / result.maxScore) * 100) : 0;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-3 font-heading text-2xl font-semibold">
            {student.name || "Your video"}
            <Badge variant={resultVariant(result.status)}>{result.status}</Badge>
          </CardTitle>
          <CardDescription className="text-base text-foreground/70">
            {[student.project, student.rubricSet ? `Set ${student.rubricSet}` : null, student.lastUpdated && `Updated ${student.lastUpdated}`]
              .filter(Boolean)
              .join(" · ")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <p className="font-mono text-3xl font-semibold">
              {result.totalScore}
              <span className="text-lg text-muted-foreground"> / {result.maxScore}</span>
            </p>
            <p className="text-sm text-muted-foreground">Clearing score: {result.clearingScore}</p>
          </div>
          <Progress value={percent} />
        </CardContent>
      </Card>

      {summary.overallFeedback ? (
        <Section title="Overall feedback">
          <p className="text-sm leading-relaxed">{summary.overallFeedback}</p>
          {summary.strengths.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Strengths</p>
              <ul className="space-y-2 text-sm leading-relaxed">
                {summary.strengths.map((item, index) => (
                  <li key={index} className="flex gap-2">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-current text-emerald-600" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Section>
      ) : null}

      {report.scores.length > 0 ? (
        <Section title="Scores" description="Each question, the marks you earned and where it stands.">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Question</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.scores.map((item) => (
                <TableRow key={item.key}>
                  <TableCell className="font-medium">{item.label}</TableCell>
                  <TableCell className="text-right font-mono">
                    {item.score} / {item.max}
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge variant={scoreVariant(item.status)}>{item.status}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      ) : null}

      {report.weakAreas.length > 0 ? (
        <Section title="Areas to work on" description="Ordered by the marks you can gain back first.">
          {report.weakAreas.map((area) => (
            <div key={area.key} className="space-y-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {area.priority}. {area.label}
                </p>
                <span className="font-mono text-sm">
                  {area.score} / {area.max}
                </span>
              </div>
              {area.issue ? <p className="text-sm leading-relaxed">{area.issue}</p> : null}
              {area.howToFix.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">How to improve</p>
                  <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed">
                    {area.howToFix.map((step, index) => (
                      <li key={index}>{step}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ))}
        </Section>
      ) : null}

      <Section title="Red flags">
        {report.redFlags.length === 0 ? (
          <p className="text-sm text-muted-foreground">No red flags were recorded for this video.</p>
        ) : (
          report.redFlags.map((flag, index) => (
            <div key={index} className="space-y-2 rounded-lg border p-4">
              <p className="font-medium">{flag.flag}</p>
              {flag.explanation ? <p className="text-sm leading-relaxed">{flag.explanation}</p> : null}
              {flag.action ? (
                <p className="text-sm">
                  <span className="font-medium">Action: </span>
                  {flag.action}
                </p>
              ) : null}
            </div>
          ))
        )}
      </Section>

      {report.recordingChecklist.length > 0 ? (
        <Section title="Checklist for your next video">
          <ul className="space-y-2 text-sm leading-relaxed">
            {report.recordingChecklist.map((item, index) => (
              <li key={index} className="flex gap-2">
                <span className="mt-0.5 inline-block size-4 shrink-0 rounded border" aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}
