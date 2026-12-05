import "server-only";

/**
 * Loom video interview reports. The feedback API is a Google Apps Script web app over a sheet.
 * Each sheet row is one submitted video. The row holds the student's Loom link in row_values,
 * and the generated report JSON in raw_feedback once it has been saved. Runs on the server only,
 * so the URL and token never reach the browser.
 */

export type LoomScoreStatus = "Met" | "Partly met" | "Not met";
export type LoomResultStatus = "Cleared" | "Borderline" | "Not cleared";

export type LoomReport = {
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
  /** Embed link for the player, or null when no Loom link could be found. */
  embedUrl: string | null;
  /** The student's own Loom link, for opening the video in Loom. */
  shareUrl: string | null;
  /** Null while the report is still being prepared. */
  report: LoomReport | null;
};

type LoomRow = {
  sheetRow: number;
  rowValues: string;
  rawFeedback: unknown;
};

type FetchResult = { ok: true; rows: LoomRow[] } | { ok: false };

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

/** Reads every row for one email. Returns ok:false when the service cannot be reached or refuses the request. */
async function fetchRows(email: string): Promise<FetchResult> {
  const base = process.env.AS_LOOM_VIDEO_URL;
  const token = process.env.AS_LOOM_VIDEO_TOKEN;
  if (!base || !token) return { ok: true, rows: [] };

  const url = new URL(base);
  url.searchParams.set("action", "by_email");
  url.searchParams.set("email", email);
  url.searchParams.set("token", token);

  let body: unknown;
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(25_000) });
    body = await response.json();
  } catch {
    // The URL carries the token, so only a fixed message is logged.
    console.error("Loom feedback service could not be reached");
    return { ok: false };
  }

  if (!isObj(body) || body.ok !== true) {
    const stage = isObj(body) && isObj(body.error) ? str(body.error.stage) : "unknown";
    console.error(`Loom feedback service returned an error at stage: ${stage}`);
    return { ok: false };
  }

  const rows = list(body.rows)
    .filter(isObj)
    .map((row) => ({
      sheetRow: num(row.sheet_row) ?? 0,
      rowValues: str(row.row_values),
      rawFeedback: row.raw_feedback,
    }))
    .filter((row) => row.sheetRow > 0);
  return { ok: true, rows };
}

function toItem(row: LoomRow): LoomItem {
  const links = loomLinks(row.rowValues);
  const report = parseSavedReport(row.rawFeedback);
  return {
    sheetRow: row.sheetRow,
    embedUrl: links?.embedUrl ?? null,
    shareUrl: links?.shareUrl ?? null,
    report,
  };
}

/** Every video the student has submitted, in sheet order. Empty when the feature is not configured or unreachable. */
export async function loadLoomItems(email: string): Promise<LoomItem[]> {
  const result = await fetchRows(email);
  if (!result.ok) return [];
  return result.rows.map(toItem);
}

export type LoomLookup = { state: "found"; item: LoomItem } | { state: "missing" } | { state: "unavailable" };

/** One video, looked up again by its sheet row. The email comes from the session, so a student only sees their own. */
export async function loadLoomItem(email: string, sheetRow: number): Promise<LoomLookup> {
  const result = await fetchRows(email);
  if (!result.ok) return { state: "unavailable" };
  const row = result.rows.find((candidate) => candidate.sheetRow === sheetRow);
  return row ? { state: "found", item: toItem(row) } : { state: "missing" };
}
