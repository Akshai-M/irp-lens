import { ArrowUpRight, Check, Target } from "lucide-react";
import { WeekTasks } from "@/components/week-tasks";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ConceptView, DomainView, ReportView, WeekView } from "@/lib/report";

// Palette from the design: header and buttons, page, cards, panels, borders, text, lighter text.
const GREEN = "#0B422F";
const PAGE = "#F9F5ED";
const CARD_BG = "#FEFCF8";
const PANEL = "#F1EBDE";
const BORDER = "#DDD7C9";
const TEXT = "#0C1F17";
const MUTED = "#4E5F57";

// Status colors.
const STRONG = "#0B764D";
const PARTLY = "#AD7300";
const NEEDS_WORK = "#B95115";
const NOT_YET = "#48658B";

const CARD = "min-w-0 rounded-2xl border p-5 sm:p-6";
const LABEL = "text-[11px] font-medium uppercase tracking-[0.14em]";
const CALLOUT = "rounded-xl p-4 text-sm";

type Score = { value: number; max: number };

/** Reads "82", "82/100" or "3 / 5". Returns null when the text has no number, such as "Not cleared". */
function parseScore(raw: string, fallbackMax: number): Score | null {
  const match = /(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?/.exec(raw);
  if (!match) return null;
  const value = Number(match[1]);
  const max = match[2] ? Number(match[2]) : fallbackMax;
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return null;
  return { value, max };
}

/** "Partly There" becomes "Partly there", as in the design. */
function sentenceCase(label: string): string {
  return label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
}

function statusColor(status: string): string {
  switch (status) {
    case "strong":
      return STRONG;
    case "partly_there":
      return PARTLY;
    case "needs_work":
      return NEEDS_WORK;
    default:
      return NOT_YET;
  }
}

function StatusChip({ status, label }: { status: string; label: string }) {
  if (!label) return null;
  const color = statusColor(status);
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
      style={{ color, backgroundColor: `${color}1F` }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      {sentenceCase(label)}
    </span>
  );
}

function ScoreRing({ score }: { score: Score }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const fraction = Math.min(1, Math.max(0, score.value / score.max));
  return (
    <div className="relative size-24 shrink-0 sm:size-28">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={radius} fill="none" stroke={PANEL} strokeOpacity="0.25" strokeWidth="6" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={PANEL}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-semibold sm:text-2xl">{score.value}</span>
        <span className="text-[10px] uppercase tracking-wider opacity-70">out of {score.max}</span>
      </div>
    </div>
  );
}

/** Five segments, filled in proportion to the score. */
function SegmentBar({ score }: { score: Score | null }) {
  const filled = score ? Math.round((score.value / score.max) * 5) : 0;
  return (
    <div className="mt-2 flex gap-1" aria-hidden>
      {Array.from({ length: 5 }, (_, index) => (
        <span
          key={index}
          className="h-1.5 flex-1 rounded-full"
          style={{ backgroundColor: index < filled ? GREEN : BORDER }}
        />
      ))}
    </div>
  );
}

function Points({ items, tone }: { items: string[]; tone: "good" | "improve" | "plain" }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-2 text-sm leading-relaxed">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2.5">
          {tone === "plain" ? (
            <span className="mt-2 size-1 shrink-0 rounded-full" style={{ backgroundColor: TEXT }} aria-hidden />
          ) : tone === "good" ? (
            <Check aria-hidden className="mt-0.5 size-4 shrink-0" style={{ color: STRONG }} />
          ) : (
            <ArrowUpRight aria-hidden className="mt-0.5 size-4 shrink-0" style={{ color: NEEDS_WORK }} />
          )}
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function ConceptCard({ concept }: { concept: ConceptView }) {
  return (
    <div className="min-w-0 space-y-3 rounded-xl border p-4" style={{ borderColor: BORDER }}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-medium">{concept.name}</p>
        <StatusChip status={concept.status} label={concept.statusLabel} />
      </div>
      {concept.wentWell ? (
        <div className="space-y-1 text-sm">
          <p className={`${LABEL} text-[10px]`} style={{ color: STRONG }}>Went well</p>
          <p className="leading-relaxed">{concept.wentWell}</p>
        </div>
      ) : null}
      {concept.gap ? (
        <div className="space-y-1 text-sm">
          <p className={`${LABEL} text-[10px]`} style={{ color: NEEDS_WORK }}>The gap</p>
          <p className="leading-relaxed">{concept.gap}</p>
        </div>
      ) : null}
      {concept.toWorkOn ? (
        <div className="space-y-1 text-sm">
          <p className={`${LABEL} text-[10px]`} style={{ color: MUTED }}>What to work on</p>
          <p className="leading-relaxed">{concept.toWorkOn}</p>
        </div>
      ) : null}
    </div>
  );
}

function DomainSection({ domain, index, total }: { domain: DomainView; index: number; total: number }) {
  const score = parseScore(domain.rating, 5);
  return (
    <section className={`${CARD} space-y-4`} style={{ backgroundColor: CARD_BG, borderColor: BORDER }}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className={LABEL} style={{ color: MUTED }}>
            Section {index + 1} of {total}
          </p>
          <h2 className="truncate font-heading text-xl font-semibold tracking-tight" title={domain.name}>{domain.name}</h2>
        </div>
        {domain.rating ? (
          <p className="font-heading text-xl">
            {score ? (
              <>
                {score.value}
                <span className="text-sm" style={{ color: MUTED }}> / {score.max}</span>
              </>
            ) : (
              domain.rating
            )}
          </p>
        ) : null}
      </div>

      {domain.summary ? <p className="text-sm leading-relaxed">{domain.summary}</p> : null}

      {domain.wentWell.length > 0 || domain.improvements.length > 0 ? (
        <div className="grid gap-x-8 gap-y-3 md:grid-cols-2">
          <div className="min-w-0 space-y-2">
            <p className="text-xs font-medium" style={{ color: STRONG }}>What went well</p>
            <Points items={domain.wentWell} tone="good" />
          </div>
          <div className="min-w-0 space-y-2">
            <p className="text-xs font-medium" style={{ color: NEEDS_WORK }}>Areas to improve</p>
            <Points items={domain.improvements} tone="improve" />
          </div>
        </div>
      ) : null}

      {domain.strongerLooksLike ? (
        <div className={`${CALLOUT} flex gap-3`} style={{ backgroundColor: PANEL }}>
          <Target aria-hidden className="mt-0.5 size-4 shrink-0" style={{ color: GREEN }} />
          <div className="space-y-1">
            <p className="font-medium">What a stronger performance looks like</p>
            <p style={{ color: MUTED }}>{domain.strongerLooksLike}</p>
          </div>
        </div>
      ) : null}

      {domain.concepts.length > 0 ? (
        <div className="space-y-3">
          <p className={LABEL} style={{ color: MUTED }}>Topic by topic</p>
          <div className="grid gap-3 md:grid-cols-2">
            {domain.concepts.map((concept) => (
              <ConceptCard key={concept.name} concept={concept} />
            ))}
          </div>
        </div>
      ) : null}

      {domain.breakdown.length > 0 ? (
        <div className="space-y-2">
          <p className={LABEL} style={{ color: MUTED }}>Scoring breakdown</p>
          <Points items={domain.breakdown} tone="plain" />
        </div>
      ) : null}

      {domain.actionItems.length > 0 ? (
        <div className="space-y-2 border-t pt-4" style={{ borderColor: BORDER }}>
          <h3 className="font-heading text-base font-semibold">Suggested next steps</h3>
          <Points items={domain.actionItems} tone="plain" />
        </div>
      ) : null}
    </section>
  );
}

function WeekCard({ week }: { week: WeekView }) {
  return (
    <div className={`${CARD} grid gap-5 sm:grid-cols-[88px_minmax(0,1fr)] sm:gap-8`} style={{ backgroundColor: CARD_BG, borderColor: BORDER }}>
      <div>
        <p className={LABEL} style={{ color: MUTED }}>Week</p>
        <p className="font-heading text-3xl font-semibold" style={{ color: GREEN }}>{week.week}</p>
      </div>
      <div className="min-w-0 space-y-4">
        <h3 className="font-heading text-lg font-semibold">{week.focus}</h3>
        {week.why ? (
          <p className="text-sm leading-relaxed">
            <span className="font-medium">Why: </span>
            <span style={{ color: MUTED }}>{week.why}</span>
          </p>
        ) : null}
        <WeekTasks tasks={week.tasks} />
        {week.target ? (
          <div className={`${CALLOUT} flex gap-3`} style={{ backgroundColor: PANEL }}>
            <Target aria-hidden className="mt-0.5 size-4 shrink-0" style={{ color: GREEN }} />
            <p>
              <span className="font-medium">Target: </span>
              {week.target}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function FeedbackReport({ report }: { report: ReportView }) {
  const score = parseScore(report.overallScore, 100);
  const cleared = report.clearanceStatus.toLowerCase() === "cleared";

  return (
    <div className="min-w-0 space-y-6 rounded-2xl p-4 sm:p-6" style={{ backgroundColor: PAGE, color: TEXT }}>
      {report.source === "fallback" ? (
        <Alert>
          <AlertDescription>
            The full written feedback is not available yet. Showing the scores and remarks from the interview sheet.
          </AlertDescription>
        </Alert>
      ) : null}

      <section className="rounded-2xl p-6 sm:p-8" style={{ backgroundColor: GREEN, color: CARD_BG }}>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-5">
            <p className={`text-[11px] uppercase tracking-[0.16em]`} style={{ color: BORDER }}>Interview feedback report</p>
            <h1 className="break-words font-heading text-2xl font-semibold sm:text-3xl">{report.candidateName || "Student"}</h1>
            <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
              {report.track ? (
                <div>
                  <dt className="text-xs" style={{ color: BORDER }}>Track</dt>
                  <dd>{report.track}</dd>
                </div>
              ) : null}
              {report.interviewDate ? (
                <div>
                  <dt className="text-xs" style={{ color: BORDER }}>Interview date</dt>
                  <dd>{report.interviewDate}</dd>
                </div>
              ) : null}
              {report.candidateEmail ? (
                <div className="min-w-0">
                  <dt className="text-xs" style={{ color: BORDER }}>Email</dt>
                  <dd className="break-all">{report.candidateEmail}</dd>
                </div>
              ) : null}
            </dl>
          </div>

          <div className="flex items-center gap-6">
            {score ? (
              <ScoreRing score={score} />
            ) : report.overallScore ? (
              <p className="font-heading text-xl">{report.overallScore}</p>
            ) : null}
            {report.clearanceStatus ? (
              <div className="space-y-2">
                <p className="text-[11px] uppercase tracking-[0.14em]" style={{ color: BORDER }}>Result</p>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium"
                  style={
                    cleared
                      ? { backgroundColor: PANEL, color: GREEN }
                      : { backgroundColor: NEEDS_WORK, color: CARD_BG }
                  }
                >
                  {cleared ? <Check aria-hidden className="size-3.5" /> : null}
                  {report.clearanceStatus}
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-3">
          <p className={LABEL} style={{ color: MUTED }}>Summary</p>
          <p className="text-base leading-relaxed">{report.executiveSummary || "No summary is available yet."}</p>
        </div>
        {report.domains.length > 0 ? (
          <div className={CARD} style={{ backgroundColor: CARD_BG, borderColor: BORDER }}>
            <p className={LABEL} style={{ color: MUTED }}>At a glance</p>
            <ul className="mt-4 divide-y" style={{ borderColor: BORDER }}>
              {report.domains.map((domain) => {
                const domainScore = parseScore(domain.rating, 5);
                return (
                  <li key={domain.id} className="py-3">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate">{domain.name}</span>
                      <span className="shrink-0 font-heading text-base">
                        {domainScore ? (
                          <>
                            {domainScore.value}
                            <span className="text-xs" style={{ color: MUTED }}> / {domainScore.max}</span>
                          </>
                        ) : (
                          domain.rating || "—"
                        )}
                      </span>
                    </div>
                    <SegmentBar score={domainScore} />
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </section>

      {report.domains.length > 0 ? (
        <Tabs defaultValue={report.domains[0].id} className="flex w-full min-w-0 flex-col gap-2">
          <TabsList className="grid h-auto! w-full grid-cols-1 items-stretch gap-3 bg-transparent p-0 sm:grid-cols-2 lg:grid-cols-4">
            {report.domains.map((domain) => {
              const domainScore = parseScore(domain.rating, 5);
              return (
                <TabsTrigger
                  key={domain.id}
                  value={domain.id}
                  className="h-full min-w-0 flex-col items-stretch justify-between gap-2 whitespace-normal rounded-xl border px-4 py-3 text-left shadow-none after:hidden data-active:border-[#0B422F] data-active:ring-2 data-active:ring-[#0B422F]"
                  style={{ backgroundColor: CARD_BG, borderColor: BORDER, color: TEXT }}
                >
                  <div className="flex justify-end">
                    <StatusChip status={domain.status} label={domain.statusLabel} />
                  </div>
                  <span className="flex min-w-0 items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-sm font-medium">{domain.name}</span>
                    <span className="shrink-0 whitespace-nowrap font-heading text-lg">
                      {domainScore ? (
                        <>
                          {domainScore.value}
                          <span className="text-xs" style={{ color: MUTED }}> / {domainScore.max}</span>
                        </>
                      ) : (
                        domain.rating || "—"
                      )}
                    </span>
                  </span>
                </TabsTrigger>
              );
            })}
          </TabsList>
          {report.domains.map((domain, index) => (
            <TabsContent key={domain.id} value={domain.id}>
              <DomainSection domain={domain} index={index} total={report.domains.length} />
            </TabsContent>
          ))}
        </Tabs>
      ) : null}

      {report.overall ? (
        <section className={`${CARD} space-y-6`} style={{ backgroundColor: CARD_BG, borderColor: BORDER }}>
          <div className="space-y-2">
            <p className={LABEL} style={{ color: MUTED }}>Overall evaluation</p>
            <h2 className="font-heading text-xl font-semibold tracking-tight">The full picture</h2>
          </div>
          {report.overall.summary ? <p className="text-sm leading-relaxed">{report.overall.summary}</p> : null}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="min-w-0 rounded-xl border p-4 sm:p-5" style={{ borderColor: BORDER }}>
              <p className="mb-3 text-xs font-medium" style={{ color: STRONG }}>What went well</p>
              <Points items={report.overall.wentWell} tone="good" />
            </div>
            <div className="min-w-0 rounded-xl border p-4 sm:p-5" style={{ borderColor: BORDER }}>
              <p className="mb-3 text-xs font-medium" style={{ color: NEEDS_WORK }}>Areas to improve</p>
              <Points items={report.overall.improvements} tone="improve" />
            </div>
          </div>
          {report.overall.actionItems.length > 0 ? (
            <div className="rounded-xl border p-4 sm:p-5" style={{ borderColor: BORDER }}>
              <p className="mb-3 text-sm font-medium">Habits to build</p>
              <Points items={report.overall.actionItems} tone="plain" />
            </div>
          ) : null}
        </section>
      ) : null}

      {report.overall?.nextStep ? (
        <section className="space-y-3 rounded-2xl p-6 sm:p-8" style={{ backgroundColor: GREEN, color: CARD_BG }}>
          <p className="text-[11px] uppercase tracking-[0.16em]" style={{ color: BORDER }}>Your next focus</p>
          <p className="font-heading text-lg leading-relaxed sm:text-xl">{report.overall.nextStep}</p>
        </section>
      ) : null}

      {report.weeklyPlan.length > 0 ? (
        <section className="space-y-4">
          <div className="space-y-2">
            <p className={LABEL} style={{ color: MUTED }}>Study plan</p>
            <h2 className="font-heading text-xl font-semibold tracking-tight">Your {report.weeklyPlan.length}-week plan</h2>
          </div>
          {report.weeklyPlan.map((week) => (
            <WeekCard key={week.week} week={week} />
          ))}
        </section>
      ) : null}

      {report.contextNote ? (
        <section className="rounded-2xl border border-dashed p-5 sm:p-6" style={{ borderColor: BORDER, backgroundColor: CARD_BG }}>
          <p className={LABEL} style={{ color: MUTED }}>A note for next time</p>
          <p className="mt-2 text-sm leading-relaxed">{report.contextNote}</p>
        </section>
      ) : null}
    </div>
  );
}
