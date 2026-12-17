import { TRACKS, type TrackId } from "@/lib/config";
import { lookupStudentRows, type SheetRow, type StudentLookup } from "@/lib/feedback";
import { buildReportView, type ReportView } from "@/lib/report";
import type { UpstreamError } from "@/lib/upstream";

/** One interview attempt for one track. */
export type Attempt = {
  /** Unique within one track's list, so it can be used as a React key and for selection. */
  key: string;
  /** The sheet UID. The same UID can appear on more than one row. */
  id: string;
  trackId: TrackId;
  /** Submission time in milliseconds, or null when the sheet has no usable date. */
  submittedAt: number | null;
  dateLabel: string;
  /** Numeric overall score, or null when it cannot be read. */
  score: number | null;
  scoreLabel: string;
  clearance: string;
  report: ReportView;
};

/** Every attempt the student has, per track, newest first. */
export type StudentRecord = Record<TrackId, Attempt[]>;

/** The sheet writes dates day first, for example 11/09/2026 20:00 for 11 September 2026. */
const DAY_FIRST = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

/**
 * Reads one sheet date as a timestamp. Day-first dates are read as Indian time (+05:30), so every
 * server and browser sorts them the same way. Other formats, such as ISO, use the standard parser.
 */
function parseSheetDate(value: string): number | null {
  const text = value.trim();
  const match = DAY_FIRST.exec(text);
  const iso = match
    ? `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}T${(match[4] ?? "0").padStart(2, "0")}:${match[5] ?? "00"}:${match[6] ?? "00"}+05:30`
    : text;
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : time;
}

function submittedAt(row: SheetRow): number | null {
  const candidates = [row["Feedback Submitted At"], [row["Date"], row["Time"]].filter(Boolean).join(" ")];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const time = parseSheetDate(String(candidate));
    if (time !== null) return time;
  }
  return null;
}

function toAttempt(trackId: TrackId, row: SheetRow, index: number): Attempt {
  const report = buildReportView(row);
  const parsed = Number.parseFloat(report.overallScore);
  const time = submittedAt(row);
  return {
    key: `${trackId}-${index}`,
    id: String(row["UID"] ?? "").trim() || `${trackId}-${index}`,
    trackId,
    submittedAt: time,
    dateLabel: time !== null ? new Date(time).toLocaleDateString("en-IN", { dateStyle: "medium" }) : report.interviewDate,
    score: Number.isNaN(parsed) ? null : parsed,
    scoreLabel: report.overallScore || "—",
    clearance: report.clearanceStatus,
    report,
  };
}

/** Newest first. Attempts without a date go last. */
export function sortLatestFirst(attempts: Attempt[]): Attempt[] {
  return [...attempts].sort((a, b) => (b.submittedAt ?? -Infinity) - (a.submittedAt ?? -Infinity));
}

/** Highest score wins. On a tie the newer attempt wins. */
export function pickBest(attempts: Attempt[]): Attempt | null {
  let best: Attempt | null = null;
  for (const attempt of sortLatestFirst(attempts)) {
    if (attempt.score === null) continue;
    if (best === null || attempt.score > (best.score ?? -Infinity)) best = attempt;
  }
  return best;
}

export function buildStudentRecord(rows: Record<TrackId, SheetRow[]>): StudentRecord {
  const record = {} as StudentRecord;
  for (const track of TRACKS) {
    const attempts = (rows[track.id] ?? []).map((row, index) => toAttempt(track.id, row, index));
    record[track.id] = sortLatestFirst(attempts);
  }
  return record;
}

export type StudentLoad =
  | { ok: true; record: StudentRecord; unavailable: TrackId[]; errors: UpstreamError[] }
  | Extract<StudentLookup, { ok: false }>;

/** Loads and groups every attempt for one student. Shared by the pages and the actions. */
export async function loadStudentRecord(email: string): Promise<StudentLoad> {
  const lookup = await lookupStudentRows(email);
  if (!lookup.ok) return lookup;
  return { ok: true, record: buildStudentRecord(lookup.rows), unavailable: lookup.unavailable, errors: lookup.errors };
}

export function totalAttempts(record: StudentRecord): number {
  return TRACKS.reduce((sum, track) => sum + record[track.id].length, 0);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The student's enrolment UIDs, taken from the UID on each feedback row. Used to link the login to the enrolment sheet. */
export function feedbackUids(record: StudentRecord): string[] {
  const uids = Object.values(record)
    .flat()
    .map((attempt) => attempt.id.toLowerCase())
    .filter((id) => UUID.test(id));
  return [...new Set(uids)];
}
