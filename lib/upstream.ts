/**
 * Shared handling for calls to the Apps Script endpoints (track sheets and the Loom video service).
 * Every failure gets a stable code and a readable message. The code and the reason are written to the
 * server log with a `[PREFIX]` tag, so a failure can be found in the Vercel logs and matched to the
 * code shown on the page. Tokens and student emails are redacted from anything logged.
 */

export const UPSTREAM_TIMEOUT_MS = 25_000;

export type UpstreamError = { code: string; message: string };

export type UpstreamResult = { ok: true; body: unknown } | { ok: false; error: UpstreamError };

/** Logs one failure and returns it, so callers can return the result directly. */
export function upstreamFailure(
  prefix: string,
  code: string,
  message: string,
  detail: string,
): { ok: false; error: UpstreamError } {
  const fullCode = `${prefix}_${code}`;
  console.error(`[${prefix}] ${fullCode}: ${detail}`);
  return { ok: false, error: { code: fullCode, message } };
}

/** Removes secrets from text before it is logged, and keeps the log line short. */
export function redact(text: string, secrets: string[]): string {
  let out = text;
  for (const secret of secrets) {
    if (secret) out = out.split(secret).join("[REDACTED]");
  }
  return out.replace(/\s+/g, " ").trim().slice(0, 300);
}

/** Node hides the real network reason (such as ECONNREFUSED) in nested causes. This finds the first code. */
function errorCause(err: unknown, depth = 0): string {
  if (depth > 3 || typeof err !== "object" || err === null) return "";
  const code = (err as { code?: unknown }).code;
  if (typeof code === "string" && code) return code;
  const cause = (err as { cause?: unknown }).cause;
  const nested = (err as { errors?: unknown }).errors;
  for (const next of [cause, ...(Array.isArray(nested) ? nested : [])]) {
    const found = errorCause(next, depth + 1);
    if (found) return found;
  }
  return "";
}

/** Calls one endpoint and returns its parsed JSON, or a coded failure. */
export async function fetchUpstreamJson(options: {
  prefix: string;
  name: string;
  url: URL;
  secrets: string[];
}): Promise<UpstreamResult> {
  const { prefix, name, url, secrets } = options;
  const started = Date.now();

  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
  } catch (err) {
    const elapsed = Date.now() - started;
    const kind = err instanceof Error ? err.name : "UnknownError";
    if (kind === "TimeoutError" || kind === "AbortError") {
      return upstreamFailure(
        prefix,
        "TIMEOUT",
        `${name} did not respond within ${UPSTREAM_TIMEOUT_MS / 1000} seconds. Please refresh in a moment.`,
        `no response after ${elapsed} ms (${kind})`,
      );
    }
    const cause = errorCause(err);
    return upstreamFailure(
      prefix,
      "NETWORK",
      `${name} could not be reached. Please refresh in a moment.`,
      `${kind} after ${elapsed} ms${cause ? `, cause ${cause}` : ""}`,
    );
  }

  const elapsed = Date.now() - started;
  const contentType = response.headers.get("content-type") ?? "none";
  const text = await response.text().catch(() => "");

  if (!response.ok) {
    return upstreamFailure(
      prefix,
      "HTTP_ERROR",
      `${name} returned HTTP ${response.status}. Please contact the team if this continues.`,
      `HTTP ${response.status} after ${elapsed} ms, content-type ${contentType}, body "${redact(text, secrets)}"`,
    );
  }

  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return upstreamFailure(
      prefix,
      "NOT_JSON",
      `${name} sent a reply that is not JSON. Its deployment access setting may be wrong.`,
      `HTTP ${response.status} after ${elapsed} ms, content-type ${contentType}, body starts "${redact(text, secrets)}"`,
    );
  }
}

/** The code text shown under an unavailable message, for example " (Error code: LOOM_TIMEOUT)". */
export function errorCodeNote(errors: UpstreamError[]): string {
  const codes = [...new Set(errors.map((error) => error.code))];
  return codes.length > 0 ? ` (Error code: ${codes.join(", ")})` : "";
}
