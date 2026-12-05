/**
 * Generates a Loom video feedback report for one student with Claude.
 *
 * Usage:
 *   npm run loom:generate -- --email student@example.com           draft only, written to loom-drafts/
 *   npm run loom:generate -- --email student@example.com --save    also saves the draft to the sheet
 *   npm run loom:generate -- --failed                              every Fail row, one at a time, saved to the sheet
 *                                                                  (local JSON kept; prints raw Anthropic KPI)
 *
 * Only rows with no saved report are processed. Rows that already have a report are never overwritten.
 * Claude receives only the row_values text and the system prompt. Drafts contain personal data,
 * so the output folder is gitignored.
 */
import { config } from "dotenv";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { LOOM_VIDEO_SYSTEM_PROMPT } from "@/prompts/loom-video-system-prompt";

config({ path: ".env.local" });

const MODEL = "claude-opus-5-5";
const MAX_TOKENS = 16000;
/** One retry, with the validation error sent back to the model. */
const ATTEMPTS = 2;
const REQUIRED_KEYS = ["student", "result", "summary", "scores", "weak_areas", "red_flags", "recording_checklist"];
const RESULT_STATUSES = ["Cleared", "Borderline", "Not cleared"];
const SCORE_STATUSES = ["Met", "Partly met", "Not met"];

type Row = {
  sheet_row: number;
  user_id: string;
  email: string;
  status: string;
  row_values: string;
  raw_feedback: unknown;
  api_status_message: string;
};

// The model's JSON is untyped here; the script reads fields defensively.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Report = Record<string, any>;

/** The model found no evaluation data. Retrying cannot fix the row, so this is not retried. */
class NoEvaluationData extends Error {}

function argValue(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function feedbackApi(): { url: string; token: string } {
  const url = process.env.AS_LOOM_VIDEO_URL;
  const token = process.env.AS_LOOM_VIDEO_TOKEN;
  if (!url || !token) throw new Error("AS_LOOM_VIDEO_URL and AS_LOOM_VIDEO_TOKEN must be set in .env.local");
  return { url, token };
}

/** Every row for one email. The token goes in the query string, so the URL is never printed. */
async function fetchRows(email: string): Promise<Row[]> {
  const { url, token } = feedbackApi();
  const target = new URL(url);
  target.searchParams.set("action", "by_email");
  target.searchParams.set("email", email);
  target.searchParams.set("token", token);

  const body = (await (await fetch(target, { cache: "no-store" })).json()) as {
    ok: boolean;
    rows?: Row[];
    error?: { stage?: string };
  };
  if (!body.ok) throw new Error(`Feedback API returned an error at stage: ${body.error?.stage ?? "unknown"}`);
  return body.rows ?? [];
}

/** POSTs one action to the feedback API. The HTTP status is always 200, so the ok field decides. */
async function postAction(payload: Record<string, unknown>): Promise<void> {
  const { url, token } = feedbackApi();
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ ...payload, token }),
  });
  const body = (await response.json()) as { ok: boolean; error?: { stage?: string; message?: string } };
  if (!body.ok) throw new Error(`Feedback API rejected the write at stage ${body.error?.stage}: ${body.error?.message}`);
}

function isPending(row: Row): boolean {
  return String(row.raw_feedback ?? "").trim() === "";
}

/** Reads the reply as JSON, removing any code fence. Then checks the parts the server and the report rely on. */
function checkReport(text: string, row: Row): Report {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  const report = JSON.parse(cleaned) as Report;

  if (typeof report.error === "string") throw new NoEvaluationData(report.error);
  for (const key of REQUIRED_KEYS) {
    if (!(key in report)) throw new Error(`Missing "${key}"`);
  }
  if (!RESULT_STATUSES.includes(report.result?.status)) throw new Error(`Unknown result status "${report.result?.status}"`);
  if (!Array.isArray(report.scores) || report.scores.length === 0) throw new Error(`"scores" must be a non-empty list`);

  for (const item of report.scores) {
    const score = Number(item.score);
    const max = Number(item.max);
    if (!Number.isFinite(score) || !Number.isFinite(max) || score < 0 || score > max) {
      throw new Error(`Score for "${item.key}" is outside 0 to its max`);
    }
    if (!SCORE_STATUSES.includes(item.status)) throw new Error(`Unknown score status for "${item.key}"`);
  }

  const sum = report.scores.reduce((total: number, item: { score: number }) => total + Number(item.score), 0);
  if (sum !== Number(report.result.total_score)) {
    throw new Error(`Scores add up to ${sum}, but total_score is ${report.result.total_score}`);
  }

  // The sheet's user_id is the source of truth. The model only sees row_values, so it may leave this blank.
  report.student.academy_user_id = row.user_id;
  return report;
}

function outDirForRaw(): string {
  return argValue("--out") ?? "loom-drafts";
}

/** Raw token counts and timing for one model call, as the API reports them. */
type Usage = {
  attempt: number;
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
  stop_reason: string | null;
  duration_ms: number;
};

async function generateChecked(client: Anthropic, row: Row, usage: Usage[]): Promise<Report> {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: `Student data:\n${row.row_values}` }];
  let lastError = "";

  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    if (attempt > 1) {
      messages.push({
        role: "user",
        content: `Your reply could not be used: ${lastError}. Return only the corrected JSON object, with no other text.`,
      });
    }

    const started = Date.now();
    const message = await client.messages
      .stream({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        thinking: { type: "adaptive" },
        output_config: { effort: "high" },
        system: [{ type: "text", text: LOOM_VIDEO_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
        messages,
      })
      .finalMessage();

    usage.push({
      attempt,
      input_tokens: message.usage.input_tokens,
      output_tokens: message.usage.output_tokens,
      cache_creation_input_tokens: message.usage.cache_creation_input_tokens ?? 0,
      cache_read_input_tokens: message.usage.cache_read_input_tokens ?? 0,
      stop_reason: message.stop_reason,
      duration_ms: Date.now() - started,
    });

    if (message.stop_reason !== "end_turn") {
      throw new Error(`Generation stopped early (${message.stop_reason})`);
    }

    const text = message.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("");
    messages.push({ role: "assistant", content: text });
    mkdirSync(outDirForRaw(), { recursive: true });
    writeFileSync(path.join(outDirForRaw(), `row-${row.sheet_row}-attempt-${attempt}.raw.txt`), text);

    try {
      return checkReport(text, row);
    } catch (error) {
      if (error instanceof NoEvaluationData) throw error;
      lastError = error instanceof Error ? error.message : "unreadable reply";
    }
  }

  throw new Error(`No valid report after ${ATTEMPTS} attempts: ${lastError}`);
}

/** Up to `limit` pending rows whose Status is Fail. Rows that were saved drop out of this list. */
async function fetchPendingFailed(limit: number): Promise<{ rows: Row[]; total_pending: number }> {
  const { url, token } = feedbackApi();
  const target = new URL(url);
  target.searchParams.set("action", "pending");
  target.searchParams.set("status", "Fail");
  target.searchParams.set("limit", String(limit));
  target.searchParams.set("token", token);

  const body = (await (await fetch(target, { cache: "no-store" })).json()) as {
    ok: boolean;
    rows?: Row[];
    total_pending?: number;
    error?: { stage?: string };
  };
  if (!body.ok) throw new Error(`Feedback API returned an error at stage: ${body.error?.stage ?? "unknown"}`);
  return { rows: body.rows ?? [], total_pending: body.total_pending ?? 0 };
}

/** Saves to the sheet. The API asks for a retry after a `lock` error, so this retries up to 3 times. */
async function saveWithRetry(payload: Record<string, unknown>): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await postAction(payload);
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!message.includes("stage lock") || attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 4000));
    }
  }
}

type RowOutcome = {
  sheet_row: number;
  user_id: string;
  /** "saved" | "save_failed_kept_locally" | "generation_failed" */
  outcome: string;
  /** "llm" when Claude was called for this row, "local_backup" when the saved JSON was reused. */
  source: "llm" | "local_backup";
  usage: Usage[];
  error: string | null;
  duration_ms: number;
};

/** One row, end to end: generate (or reuse the local backup), keep the JSON locally, then save to the sheet. */
async function processFailedRow(client: Anthropic, row: Row, outDir: string): Promise<RowOutcome> {
  const label = `Row ${row.sheet_row}`;
  const file = path.join(outDir, `row-${row.sheet_row}.json`);
  const started = Date.now();
  const result: RowOutcome = {
    sheet_row: row.sheet_row,
    user_id: row.user_id,
    outcome: "",
    source: "llm",
    usage: [],
    error: null,
    duration_ms: 0,
  };

  // A saved draft from an earlier run is reused, so a failed save never calls the model twice.
  let report: Report | null = null;
  if (existsSync(file)) {
    try {
      report = checkReport(readFileSync(file, "utf8"), row);
      result.source = "local_backup";
      console.log(`${label}: local backup found, reusing it. No model call.`);
    } catch {
      report = null;
    }
  }

  if (report === null) {
    console.log(`${label}: generating with ${MODEL}...`);
    try {
      report = await generateChecked(client, row, result.usage);
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      result.outcome = "generation_failed";
      result.error = message;
      result.duration_ms = Date.now() - started;
      console.error(`${label}: generation failed: ${message}`);
      await saveWithRetry({
        action: "save_error",
        user_id: row.user_id,
        sheet_row: row.sheet_row,
        error: message.slice(0, 300),
      }).catch((saveError: unknown) =>
        console.error(`${label}: could not record the error in the sheet: ${String(saveError)}`),
      );
      return result;
    }
    writeFileSync(file, JSON.stringify(report, null, 2));
    console.log(`${label}: generated, kept locally at ${path.resolve(file)}`);
  }

  try {
    await saveWithRetry({
      action: "save",
      user_id: row.user_id,
      sheet_row: row.sheet_row,
      raw_feedback: JSON.stringify(report),
    });
    result.outcome = "saved";
    console.log(`${label}: saved to the sheet.`);
  } catch (error) {
    result.outcome = "save_failed_kept_locally";
    result.error = error instanceof Error ? error.message : String(error);
    console.error(`${label}: feedback is ready but the sheet update failed: ${result.error}`);
    console.error(`${label}: kept locally at ${path.resolve(file)}. Not calling the model again.`);
  }
  result.duration_ms = Date.now() - started;
  return result;
}

/**
 * Processes every failed student one row at a time, then prints and saves the raw Anthropic values.
 * Run it with: npm run loom:generate -- --failed
 */
async function runFailedBatch(): Promise<void> {
  const outDir = outDirForRaw();
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, "system-prompt.txt"), LOOM_VIDEO_SYSTEM_PROMPT);

  const client = new Anthropic();
  const attempted = new Set<number>();
  const outcomes: RowOutcome[] = [];
  const started = Date.now();
  console.log(`Model ${MODEL} | max_tokens ${MAX_TOKENS} | effort high | attempts per row ${ATTEMPTS}`);

  for (;;) {
    const { rows, total_pending } = await fetchPendingFailed(25);
    const fresh = rows.filter((row) => !attempted.has(row.sheet_row));
    console.log(`\nPending failed rows: ${total_pending} in total. This batch has ${rows.length}, new ${fresh.length}.`);
    if (fresh.length === 0) break;

    for (const row of fresh) {
      attempted.add(row.sheet_row);
      outcomes.push(await processFailedRow(client, row, outDir));
    }
  }

  const calls = outcomes.flatMap((item) => item.usage);
  const sum = (pick: (u: Usage) => number) => calls.reduce((total, u) => total + pick(u), 0);
  const totals = {
    rows_processed: outcomes.length,
    saved: outcomes.filter((item) => item.outcome === "saved").length,
    save_failed_kept_locally: outcomes.filter((item) => item.outcome === "save_failed_kept_locally").length,
    generation_failed: outcomes.filter((item) => item.outcome === "generation_failed").length,
    reused_local_backup: outcomes.filter((item) => item.source === "local_backup").length,
    model_calls: calls.length,
    input_tokens: sum((u) => u.input_tokens),
    output_tokens: sum((u) => u.output_tokens),
    cache_creation_input_tokens: sum((u) => u.cache_creation_input_tokens),
    cache_read_input_tokens: sum((u) => u.cache_read_input_tokens),
    model_duration_ms: sum((u) => u.duration_ms),
    run_duration_ms: Date.now() - started,
  };

  const kpiFile = path.join(outDir, `kpi-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(kpiFile, JSON.stringify({ model: MODEL, totals, rows: outcomes }, null, 2));
  console.log("\n=== Anthropic KPI (raw values) ===");
  console.log(JSON.stringify(totals, null, 2));
  console.log(`Per-row detail: ${path.resolve(kpiFile)}`);
}

async function main(): Promise<void> {
  if (process.argv.includes("--failed")) {
    await runFailedBatch();
    return;
  }
  const email = (argValue("--email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Pass the student's email: --email student@example.com");
  const save = process.argv.includes("--save");
  const outDir = argValue("--out") ?? "loom-drafts";

  const rows = await fetchRows(email);
  if (rows.length === 0) {
    console.log("No Loom rows were found for this email.");
    return;
  }
  const pending = rows.filter(isPending);
  console.log(`Found ${rows.length} row(s) for this email. ${pending.length} have no report yet.`);
  if (pending.length === 0) {
    console.log("Nothing to generate. Every row already has a saved report.");
    return;
  }

  const client = new Anthropic();
  mkdirSync(outDir, { recursive: true });

  for (const row of pending) {
    console.log(`\nRow ${row.sheet_row}: generating with ${MODEL}...`);
    try {
      const report = await generateChecked(client, row, []);
      const file = path.join(outDir, `row-${row.sheet_row}.json`);
      writeFileSync(file, JSON.stringify(report, null, 2));

      console.log(`Student: ${report.student.name} | Project: ${report.student.project}`);
      console.log(`Score: ${report.result.total_score} / ${report.result.max_score} | Status: ${report.result.status}`);
      console.log(`Weak areas: ${report.weak_areas.length} | Red flags: ${report.red_flags.length}`);
      console.log(`Draft written to: ${path.resolve(file)}`);

      if (save) {
        await postAction({
          action: "save",
          user_id: row.user_id,
          sheet_row: row.sheet_row,
          raw_feedback: JSON.stringify(report),
        });
        console.log("Saved to the sheet.");
      } else {
        console.log("Not saved. Check the draft, then re-run with --save to write it to the sheet.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      console.error(`Row ${row.sheet_row} failed: ${message}`);
      if (save) {
        await postAction({
          action: "save_error",
          user_id: row.user_id,
          sheet_row: row.sheet_row,
          error: message.slice(0, 300),
        }).catch(() => console.error("Could not record the error in the sheet."));
      }
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
