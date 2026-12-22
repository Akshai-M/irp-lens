import type { ReactNode } from "react";
import { Download, ExternalLink } from "lucide-react";
import { RecordingChecklist } from "@/components/loom-checklist";
import {
  BORDER,
  CARD,
  CARD_BG,
  GREEN,
  LABEL,
  MUTED,
  NEEDS_WORK,
  PAGE,
  PANEL,
  PARTLY,
  STRONG,
  TEXT,
} from "@/components/report-theme";
import type { LoomReport, LoomResultStatus, LoomScoreStatus } from "@/lib/loom";
import { timePlanFor } from "@/lib/loom-time-plan";

const SCORE_COLOR: Record<LoomScoreStatus, string> = {
  Met: STRONG,
  "Partly met": PARTLY,
  "Not met": NEEDS_WORK,
};

/** Result pill on the green header: the same colours as the interview report's result pill. */
const RESULT_PILL: Record<LoomResultStatus, { backgroundColor: string; color: string }> = {
  Cleared: { backgroundColor: PANEL, color: GREEN },
  Borderline: { backgroundColor: PARTLY, color: CARD_BG },
  "Not cleared": { backgroundColor: NEEDS_WORK, color: CARD_BG },
};

function percentOf(score: number, max: number): number {
  return max > 0 ? Math.min(100, (score / max) * 100) : 0;
}

/** Coloured pill with a dot, as in the interview report. */
function Chip({ label, color }: { label: string; color: string }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
      style={{ color, backgroundColor: `${color}1F` }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      {label}
    </span>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className={`${CARD} space-y-4`} style={{ backgroundColor: CARD_BG, borderColor: BORDER }}>
      <div className="space-y-1">
        {description ? <p className={LABEL} style={{ color: MUTED }}>{description}</p> : null}
        <h2 className="font-heading text-xl font-semibold tracking-tight">{title}</h2>
      </div>
      {children}
    </section>
  );
}

/** The full video report. The layout is unchanged. Its look follows the interview report design. */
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
    <div className="min-w-0 space-y-6 rounded-2xl p-4 sm:p-6" style={{ backgroundColor: PAGE, color: TEXT }}>
      <div className="flex justify-end">
        <a
          href={downloadHref}
          download
          className="inline-flex h-8 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors hover:brightness-95"
          style={{ borderColor: GREEN, backgroundColor: CARD_BG, color: GREEN }}
        >
          <Download aria-hidden className="size-4" />
          Download (.md)
        </a>
      </div>

      <section className="rounded-2xl p-6 sm:p-8" style={{ backgroundColor: GREEN, color: CARD_BG }}>
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] md:items-center md:gap-0">
          <div className="min-w-0 space-y-5 md:pr-6">
            {student.project ? (
              <p className="text-[11px] uppercase tracking-[0.16em]" style={{ color: BORDER }}>
                {student.project}
              </p>
            ) : null}

            <h3 className="break-words font-heading text-2xl font-semibold sm:text-3xl">
              {student.name || "Your video"}
            </h3>

            <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
              <div className="min-w-0">
                <dt className="text-xs" style={{ color: BORDER }}>User ID</dt>
                {student.academyUserId ? (
                  <dd className="break-all font-mono text-xs">{student.academyUserId}</dd>
                ) : (
                  <dd className="text-xs" style={{ color: BORDER }}>Not stated</dd>
                )}
              </div>
              {shareUrl ? (
                <div>
                  <dt className="text-xs" style={{ color: BORDER }}>Reviewed submission</dt>
                  <dd>
                    <a
                      href={shareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
                    >
                      Watch Loom video
                      <ExternalLink aria-hidden className="size-3" />
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          <div className="min-w-0 space-y-3 border-t pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0" style={{ borderColor: "#0B422F" }}>
            {evaluationFound ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[11px] uppercase tracking-[0.14em]" style={{ color: BORDER }}>Total score</p>
                  <span
                    className="inline-flex items-center rounded-full px-3 py-1 text-sm font-medium"
                    style={RESULT_PILL[result.status]}
                  >
                    {result.status}
                  </span>
                </div>
                <p className="font-heading text-4xl font-semibold">
                  {result.totalScore}
                  <span className="text-lg" style={{ color: BORDER }}> / {result.maxScore}</span>
                </p>
                <div
                  role="meter"
                  aria-label="Total score"
                  aria-valuemin={0}
                  aria-valuemax={result.maxScore}
                  aria-valuenow={result.totalScore}
                  className="h-2 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: "#ffffff1F" }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${percentOf(result.totalScore, result.maxScore)}%`, backgroundColor: PANEL }}
                  />
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] uppercase tracking-[0.14em]" style={{ color: BORDER }}>Total score</p>
                <p className="font-heading text-2xl" style={{ color: PARTLY }}>Evaluation not found</p>
                <p className="text-sm" style={{ color: BORDER }}>No marks are shown for this video.</p>
              </div>
            )}
          </div>
        </div>
      </section>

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
                    <span className="mt-2 size-1.5 shrink-0 rounded-full" style={{ backgroundColor: STRONG }} aria-hidden />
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
              <li key={index} className="space-y-1 rounded-xl border p-4" style={{ borderColor: BORDER }}>
                <p className="font-medium">{item.flag}</p>
                {item.explanation ? <p>{item.explanation}</p> : null}
                {item.action ? (
                  <p>
                    <span className="font-medium" style={{ color: NEEDS_WORK }}>What to do: </span>
                    <span style={{ color: MUTED }}>{item.action}</span>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {evaluationFound && report.scores.length > 0 ? (
        <Section title="Rubric scores" description={`${report.scores.length} criteria`}>
          <ul className="divide-y" style={{ borderColor: BORDER }}>
            {report.scores.map((item) => (
              <li
                key={item.key}
                className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_9rem_4.5rem_8.5rem] sm:items-center sm:gap-4"
                style={{ borderColor: BORDER }}
              >
                <p className="text-sm font-medium">{item.label}</p>
                <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: BORDER }} aria-hidden>
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${percentOf(item.score, item.max)}%`, backgroundColor: GREEN }}
                  />
                </div>
                <p className="text-sm sm:text-right">
                  <span className="font-heading text-base">{item.score}</span>
                  <span className="text-xs" style={{ color: MUTED }}> / {item.max}</span>
                </p>
                <div className="sm:text-right">
                  <Chip label={item.status} color={SCORE_COLOR[item.status]} />
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {evaluationFound && report.weakAreas.length > 0 ? (
        <div className="space-y-6">
          <div className="space-y-1">
            <p className={LABEL} style={{ color: MUTED }}>Ordered by priority</p>
            <h3 className="font-heading text-xl font-semibold tracking-tight">Weak areas and how to fix</h3>
          </div>
          {report.weakAreas.map((area) => (
            <div key={area.key} className="min-w-0 space-y-4 rounded-2xl border p-5 sm:p-6" style={{ backgroundColor: CARD_BG, borderColor: BORDER }}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: BORDER }}>
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={LABEL} style={{ color: MUTED }}>Priority {area.priority}</span>
                  <span style={{ color: MUTED }}>·</span>
                  <span className="font-medium">{area.label}</span>
                </p>
                <span className="font-heading text-base">
                  {area.score}
                  <span className="text-xs" style={{ color: MUTED }}> / {area.max}</span>
                </span>
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-xs font-medium" style={{ color: NEEDS_WORK }}>Issue</p>
                  <p className="text-sm leading-relaxed">{area.issue}</p>
                </div>
                {area.howToFix.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-medium" style={{ color: STRONG }}>How to fix</p>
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
            <ul className="divide-y" style={{ borderColor: BORDER }}>
              {plan.map((row) => (
                <li key={row.time} className="grid grid-cols-[6.5rem_1fr] gap-4 py-2.5 text-sm" style={{ borderColor: BORDER }}>
                  <span className="font-mono" style={{ color: MUTED }}>{row.time}</span>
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
