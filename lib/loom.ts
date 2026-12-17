import "server-only";
import { fetchUpstreamJson, redact, upstreamFailure, type UpstreamError } from "@/lib/upstream";

/**
 * Loom video interview reports. The feedback API is a Google Apps Script web app over a sheet.
 * Each sheet row is one submitted video. The row holds the student's Loom link in row_values,
 * and the generated report JSON in raw_feedback once it has been saved. Runs on the server only,
 * so the URL and token never reach the browser.
 */

export type LoomScoreStatus = "Met" | "Partly met" | "Not met";
export type LoomResultStatus = "Cleared" | "Borderline" | "Not cleared";

export type LoomReport = {
  /** False when the evaluation could not be found. Scores are placeholders then and must not be shown. */
  evaluationFound: boolean;
  student: {
    name: string;
    academyUserId: string;
    project: string;
    rubricSet: "A" | "B" | null;
    loomUrl: string;
    lastUpdated: string;
  };
  result: { totalScore: number; maxScore: number; status: LoomResultStatus; clearingScore: number };
  summary: { strengths: string[]; overallFeedback: string };
  scores: { key: string; label: string; score: number; max: number; status: LoomScoreStatus }[];
  weakAreas: { priority: number; key: string; label: string; score: number; max: number; issue: string; howToFix: string[] }[];
  redFlags: { flag: string; explanation: string; action: string }[];
  recordingChecklist: string[];
};

/** One submitted video, as shown to the student. */
export type LoomItem = {
  sheetRow: number;
  /** Set when the sheet Status is Cleared or Borderline. Those videos show the result only, with no report. */
  resultOnly: "Cleared" | "Borderline" | null;
  /** Embed link for the player, or null when no Loom link could be found. */
  embedUrl: string | null;
  /** The student's own Loom link, for opening the video in Loom. */
  shareUrl: string | null;
  /** Null while the report is still being prepared. */
  report: LoomReport | null;
};

type LoomRow = {
  sheetRow: number;
  status: string;
  rowValues: string;
  rawFeedback: unknown;
};

type FetchResult = { ok: true; rows: LoomRow[] } | { ok: false; error: UpstreamError };

const LOOM_LINK = /https?:\/\/(?:www\.)?loom\.com\/(?:share|embed)\/([A-Za-z0-9]+)/;

const isObj = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const str = (value: unknown): string => (value === null || value === undefined ? "" : String(value).trim());
const num = (value: unknown): number | null => {
  const parsed = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : null;
};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const strList = (value: unknown): string[] => list(value).map(str).filter(Boolean);

/** Finds the first Loom link in the row. row_values is free text, so this is a search, not a parse. */
export function loomLinks(rowValues: string): { embedUrl: string; shareUrl: string } | null {
  const match = LOOM_LINK.exec(rowValues);
  if (!match) return null;
  return {
    embedUrl: `https://www.loom.com/embed/${match[1]}`,
    shareUrl: `https://www.loom.com/share/${match[1]}`,
  };
}

const STATUS_BY_TEXT: Record<string, LoomResultStatus> = {
  cleared: "Cleared",
  pass: "Cleared",
  borderline: "Borderline",
  "not cleared": "Not cleared",
  "not clear": "Not cleared",
  fail: "Not cleared",
};

/** Turns a parsed report into the typed shape. Returns null when the essential parts are missing. */
export function toLoomReport(value: unknown): LoomReport | null {
  if (!isObj(value)) return null;
  const student = isObj(value.student) ? value.student : null;
  const result = isObj(value.result) ? value.result : null;
  const summary = isObj(value.summary) ? value.summary : {};
  const total = num(result?.total_score);
  if (!student || !result || total === null) return null;

  const scores = list(value.scores).filter(isObj).map((item) => ({
    key: str(item.key),
    label: str(item.label),
    score: num(item.score) ?? 0,
    max: num(item.max) ?? 0,
    status: (["Met", "Partly met", "Not met"].includes(str(item.status)) ? str(item.status) : "Not met") as LoomScoreStatus,
  }));

  const weakAreas = list(value.weak_areas)
    .filter(isObj)
    .map((item) => ({
      priority: num(item.priority) ?? 0,
      key: str(item.key),
      label: str(item.label),
      score: num(item.score) ?? 0,
      max: num(item.max) ?? 0,
      issue: str(item.issue),
      howToFix: strList(item.how_to_fix),
    }));

  const redFlags = list(value.red_flags)
    .filter(isObj)
    .map((item) => ({ flag: str(item.flag), explanation: str(item.explanation), action: str(item.action) }));

  const rubricSet = str(student.rubric_set).toUpperCase();
  const statusText = str(result.status).toLowerCase();

  return {
    evaluationFound: str(value.evaluation_status) !== "not_found",
    student: {
      name: str(student.name),
      academyUserId: str(student.academy_user_id),
      project: str(student.project),
      rubricSet: rubricSet === "A" || rubricSet === "B" ? rubricSet : null,
      loomUrl: str(student.loom_url),
      lastUpdated: str(student.last_updated),
    },
    result: {
      totalScore: total,
      maxScore: num(result.max_score) ?? 100,
      status: STATUS_BY_TEXT[statusText] ?? statusFromTotal(total),
      clearingScore: num(result.clearing_score) ?? 75,
    },
    summary: { strengths: strList(summary.strengths), overallFeedback: str(summary.overall_feedback) },
    scores,
    weakAreas,
    redFlags,
    recordingChecklist: strList(value.recording_checklist),
  };
}

function statusFromTotal(total: number): LoomResultStatus {
  if (total >= 75) return "Cleared";
  if (total >= 50) return "Borderline";
  return "Not cleared";
}

/** The saved report is JSON text. Code fences are removed if present. Anything unreadable gives null. */
export function parseSavedReport(value: unknown): LoomReport | null {
  if (isObj(value)) return toLoomReport(value);
  if (typeof value !== "string" || !value.trim()) return null;
  const cleaned = value.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  try {
    return toLoomReport(JSON.parse(cleaned));
  } catch {
    return null;
  }
}

const LOOM_NAME = "Video feedback service";

/**
 * Reads every row for one email. Each failure has a code and a message, and is logged with its reason.
 * The token and the email are redacted from anything logged.
 */
async function fetchRows(email: string): Promise<FetchResult> {
  const base = process.env.AS_LOOM_VIDEO_URL?.trim();
  const token = process.env.AS_LOOM_VIDEO_TOKEN?.trim();
  const missing = [!base && "AS_LOOM_VIDEO_URL", !token && "AS_LOOM_VIDEO_TOKEN"].filter(Boolean);
  if (!base || !token) {
    return upstreamFailure(
      "LOOM",
      "NOT_CONFIGURED",
      "Video feedback is not set up on this server yet. Please contact the team.",
      `missing environment variable(s): ${missing.join(", ")}`,
    );
  }

  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return upstreamFailure(
      "LOOM",
      "BAD_URL",
      "Video feedback is misconfigured on this server. Please contact the team.",
      "AS_LOOM_VIDEO_URL is not a valid absolute URL",
    );
  }
  url.searchParams.set("action", "by_email");
  url.searchParams.set("email", email);
  url.searchParams.set("token", token);

  const secrets = [token, email];
  const result = await fetchUpstreamJson({ prefix: "LOOM", name: LOOM_NAME, url, secrets });
  if (!result.ok) return result;
  const body = result.body;

  if (!isObj(body)) {
    return upstreamFailure(
      "LOOM",
      "BAD_BODY",
      `${LOOM_NAME} sent an unexpected reply. Please refresh in a moment.`,
      `JSON value is ${Array.isArray(body) ? "an array" : typeof body}, not an object`,
    );
  }

  if (body.ok !== true) {
    const error = isObj(body.error) ? body.error : {};
    const stage = str(error.stage) || "unknown";
    const reason = redact(str(error.message) || str(error.code) || "no message given", secrets);
    if (stage === "auth") {
      return upstreamFailure(
        "LOOM",
        "AUTH",
        "The video feedback service rejected the access token. Please contact the team.",
        `stage=auth: ${reason}`,
      );
    }
    return upstreamFailure(
      "LOOM",
      "SERVICE_ERROR",
      `The video feedback service failed at stage "${stage}". Please contact the team.`,
      `stage=${stage}: ${reason}`,
    );
  }

  if (!Array.isArray(body.rows)) {
    console.warn(`[LOOM] reply has no rows list; keys: ${Object.keys(body).join(", ")}`);
  }
  const rows = list(body.rows)
    .filter(isObj)
    .map((row) => ({
      sheetRow: num(row.sheet_row) ?? 0,
      status: str(row.status),
      rowValues: str(row.row_values),
      rawFeedback: row.raw_feedback,
    }))
    .filter((row) => row.sheetRow > 0);
  console.info(`[LOOM] ok: ${rows.length} row(s) for this student`);
  return { ok: true, rows };
}

/** The sheet statuses that show the result without a report. */
function resultOnlyFor(status: string): "Cleared" | "Borderline" | null {
  const value = status.trim().toLowerCase();
  if (value === "cleared") return "Cleared";
  if (value === "borderline") return "Borderline";
  return null;
}

function toItem(row: LoomRow): LoomItem {
  const links = loomLinks(row.rowValues);
  const report = parseSavedReport(row.rawFeedback);
  return {
    sheetRow: row.sheetRow,
    resultOnly: resultOnlyFor(row.status),
    embedUrl: links?.embedUrl ?? null,
    shareUrl: links?.shareUrl ?? null,
    report,
  };
}

/** Every video the student has submitted, in sheet order. When the service fails, items is empty and error says why. */
export async function loadLoomItems(email: string): Promise<{ items: LoomItem[]; error: UpstreamError | null }> {
  const result = await fetchRows(email);
  if (!result.ok) return { items: [], error: result.error };
  return { items: result.rows.map(toItem), error: null };
}

export type LoomLookup =
  | { state: "found"; item: LoomItem }
  | { state: "missing" }
  | { state: "unavailable"; error: UpstreamError };

/** One video, looked up again by its sheet row. The email comes from the session, so a student only sees their own. */
export async function loadLoomItem(email: string, sheetRow: number): Promise<LoomLookup> {
  const result = await fetchRows(email);
  if (!result.ok) return { state: "unavailable", error: result.error };
  const row = result.rows.find((candidate) => candidate.sheetRow === sheetRow);
  return row ? { state: "found", item: toItem(row) } : { state: "missing" };
}
