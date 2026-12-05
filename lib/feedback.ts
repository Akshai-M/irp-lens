import { TRACKS, type Track, type TrackId } from "@/lib/config";
import { legacyRowsFor } from "@/lib/legacy-feedback";
import { fetchUpstreamJson, upstreamFailure, type UpstreamError } from "@/lib/upstream";

export type SheetRow = Record<string, unknown>;

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type TrackRows = Record<TrackId, SheetRow[]>;

export type StudentLookup =
  | {
      ok: true;
      rows: TrackRows;
      /** Tracks whose endpoint could not be reached. Their rows are empty, so the UI can say so. */
      unavailable: TrackId[];
      /** The reason for each unavailable track, with its error code. */
      errors: UpstreamError[];
    }
  | { ok: false; reason: "not_found" | "unavailable" | "not_configured"; errors: UpstreamError[] };

type TrackFetch = { rows: SheetRow[] } | { error: UpstreamError };

/** Reads one track's sub-sheet for one email. Each failure is logged with its code. */
async function fetchTrackRows(track: Track, baseUrl: string, email: string): Promise<TrackFetch> {
  const prefix = `TRACK_${track.id.toUpperCase()}`;
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return {
      error: upstreamFailure(
        prefix,
        "BAD_URL",
        `${track.label} feedback is misconfigured on this server. Please contact the team.`,
        `${track.endpointEnv} is not a valid absolute URL`,
      ).error,
    };
  }
  url.searchParams.append("subsheet", track.subsheet);
  url.searchParams.set("email", email);

  const result = await fetchUpstreamJson({
    prefix,
    name: `${track.label} feedback service`,
    url,
    secrets: [email],
  });
  if (!result.ok) return { error: result.error };

  const body = result.body;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return {
      error: upstreamFailure(
        prefix,
        "BAD_BODY",
        `${track.label} feedback service sent an unexpected reply. Please refresh in a moment.`,
        `JSON value is ${Array.isArray(body) ? "an array" : typeof body}, not an object`,
      ).error,
    };
  }

  const results = (body as { results?: Record<string, { data?: unknown }> }).results ?? {};
  const section = results[track.subsheet];
  if (section === undefined) {
    console.warn(`[${prefix}] sub-sheet "${track.subsheet}" is missing from the reply; keys: ${Object.keys(results).join(", ")}`);
  }
  const rows = Array.isArray(section?.data) ? (section.data as SheetRow[]) : [];
  return {
    rows: rows.filter((row) => String(row["Candidate Email"] ?? "").trim().toLowerCase() === email),
  };
}

/**
 * Fetches every interview the student has, across all tracks. Each track is read from its own
 * Apps Script endpoint. Runs on the server only, so the URLs never reach the browser.
 */
export async function lookupStudentRows(rawEmail: string): Promise<StudentLookup> {
  const email = rawEmail.trim().toLowerCase();
  const legacy = legacyRowsFor(email);
  const hasLegacy = TRACKS.some((track) => (legacy[track.id]?.length ?? 0) > 0);
  const missingEnv = TRACKS.filter((track) => !process.env[track.endpointEnv]).map((track) => track.endpointEnv);
  const configured = TRACKS.flatMap((track) => {
    const baseUrl = process.env[track.endpointEnv];
    return baseUrl ? [{ track, baseUrl }] : [];
  });
  if (missingEnv.length > 0) {
    console.warn(`[FEEDBACK] missing environment variable(s): ${missingEnv.join(", ")}`);
  }
  if (configured.length === 0 && !hasLegacy) {
    console.error("[FEEDBACK] FEEDBACK_NOT_CONFIGURED: no track endpoint is set and no stored reports match");
    return {
      ok: false,
      reason: "not_configured",
      errors: [{ code: "FEEDBACK_NOT_CONFIGURED", message: "Feedback is not set up on this server yet." }],
    };
  }

  const results = await Promise.all(
    configured.map(async ({ track, baseUrl }) => ({
      id: track.id,
      result: await fetchTrackRows(track, baseUrl, email),
    })),
  );

  const rows = {} as TrackRows;
  for (const track of TRACKS) rows[track.id] = [];
  const unavailable: TrackId[] = [];
  const errors: UpstreamError[] = [];
  for (const { id, result } of results) {
    if ("error" in result) {
      unavailable.push(id);
      errors.push(result.error);
    } else {
      rows[id] = result.rows;
    }
  }

  // Add stored reports, skipping any UID the sheet already returned.
  for (const track of TRACKS) {
    const sheetUids = new Set(rows[track.id].map((row) => String(row["UID"] ?? "").trim().toLowerCase()));
    for (const row of legacy[track.id] ?? []) {
      if (!sheetUids.has(String(row["UID"]).toLowerCase())) rows[track.id].push(row);
    }
  }

  if (configured.length > 0 && unavailable.length === configured.length && !hasLegacy) {
    return { ok: false, reason: "unavailable", errors };
  }
  const found = Object.values(rows).some((list) => list.length > 0);
  if (!found) {
    return unavailable.length > 0
      ? { ok: false, reason: "unavailable", errors }
      : { ok: false, reason: "not_found", errors: [] };
  }
  console.info(
    `[FEEDBACK] ok: ${Object.values(rows).reduce((sum, list) => sum + list.length, 0)} row(s), ${unavailable.length} track(s) unavailable`,
  );
  return { ok: true, rows, unavailable, errors };
}
