# Loom Feedback API (Google Apps Script Web App)

An API over a Google Sheet. It returns student rows that still need feedback, looks rows up by email, and stores the generated feedback JSON back into the sheet.

## Environment variables (.env)

| Key | Value |
|---|---|
| `AS_LOOM_VIDEO_URL` | The Web App `/exec` URL |
| `AS_LOOM_VIDEO_TOKEN` | Shared secret. Sent as `token` on every request |

Never hardcode, log, or commit either value.

## Sheet columns

`user_id | Email | Status | row_values | raw_feedback | api_status_message`

## How requests work

- **Base URL:** `AS_LOOM_VIDEO_URL`. Every request needs `token=AS_LOOM_VIDEO_TOKEN`.
- **GET:** token and parameters go in the query string. Apps Script cannot read custom headers, so the token cannot go in a header.
- **POST:** send a JSON string as the body with `Content-Type: text/plain;charset=utf-8`. This avoids a CORS preflight in browsers. The body must contain `token`.
- **Redirects:** Apps Script answers with a 302 redirect. The HTTP client must follow redirects.
- **HTTP status is always 200.** Never rely on the status code. Always check the `ok` field in the JSON body.
- **Success shape:** `{ "ok": true, ... }`
- **Failure shape:** `{ "ok": false, "error": { "stage": "...", "message": "..." } }`
- **Execution limit:** Apps Script runs are capped at about 6 minutes, and calls take roughly 1 to 3 seconds. Keep pending batches small (max 25).

## Row object

Every endpoint that returns rows uses this shape.

```json
{
  "sheet_row": 3,
  "user_id": "<ACADEMY_USER_ID>",
  "email": "student@example.com",
  "status": "Fail",
  "row_values": "<full student evaluation data as one string>",
  "raw_feedback": "",
  "api_status_message": ""
}
```

- `row_values` is a plain string. The API does not parse it. It contains the project, Loom URL, transcript, per-question scores, total, evaluation notes, red flags and status.
- `sheet_row` is the exact sheet row. Always send it back on `save` and `save_error`, because the same `user_id` or email can appear in several rows (for example one per project).
- `api_status_message` holds the result of the latest write attempt for that row:
  - `SUCCESS | <time> | Feedback saved (N chars)`
  - `ERROR | <time> | <stage>: <message>`

## Endpoints

### 1. List pending rows
`GET {URL}?action=pending&limit=10&status=Fail&token={TOKEN}`

| Param | Required | Notes |
|---|---|---|
| `action` | no | `pending` is the default |
| `limit` | no | Default 10, max 25 |
| `status` | no | Case-insensitive filter on the `Status` column |

A row is pending when `raw_feedback` is blank. Rows that previously failed are still pending, and their last message is in `api_status_message`.

Response:
```json
{ "ok": true, "count": 2, "total_pending": 37, "rows": [ { ...row object... } ] }
```

### 2. Look up by email
`GET {URL}?action=by_email&email=student@example.com&token={TOKEN}`

Matching is case-insensitive and ignores surrounding spaces. It returns ALL matching rows: one full row object each, in sheet order.

No match (this is `ok:true`, nothing failed):
```json
{ "ok": true, "found": false, "count": 0, "message": "No email id found: student@example.com", "rows": [] }
```

One or more matches:
```json
{ "ok": true, "found": true, "count": 2, "message": "Found 2 records for student@example.com", "rows": [ {...}, {...} ] }
```

Missing or malformed email returns `ok:false` with `stage: "request"`. URL-encode the email, especially `+`.

### 3. Get one row
`GET {URL}?action=get&user_id={ID}&sheet_row={N}&token={TOKEN}`

`sheet_row` is optional only if the `user_id` is unique. If it is not, the error message lists the sheet rows to choose from.

Response: `{ "ok": true, "row": { ...row object... } }`

### 4. Save feedback
`POST {URL}`
```json
{
  "action": "save",
  "token": "<AS_LOOM_VIDEO_TOKEN>",
  "user_id": "13f1f9ec-...",
  "sheet_row": 3,
  "raw_feedback": "<feedback JSON, as a string or an object>"
}
```

The server validates before writing. It strips ```json fences, then checks that:
- the value parses as JSON
- these keys exist: `student`, `result`, `summary`, `scores`, `weak_areas`, `red_flags`, `recording_checklist`
- `scores` is a non-empty array, and every item has numeric `score` and `max` with `0 <= score <= max`
- the scores sum equals `result.total_score`

On success it writes the cleaned JSON to `raw_feedback` and `SUCCESS | <time> | Feedback saved (N chars)` to `api_status_message`.

On a validation failure it does NOT touch `raw_feedback`. It writes `ERROR | <time> | validate: <reason>` to `api_status_message` and returns `ok:false`.

Success response: `{ "ok": true, "user_id": "...", "sheet_row": 3, "written_chars": 4210 }`

### 5. Report an error
`POST {URL}`
```json
{
  "action": "save_error",
  "token": "<AS_LOOM_VIDEO_TOKEN>",
  "user_id": "13f1f9ec-...",
  "sheet_row": 3,
  "error": "LLM timeout after 30s"
}
```

Use this when processing fails before a save (for example a timeout, rate limit or empty output), so the failure is visible in the sheet. It writes `ERROR | <time> | dashboard: <error>` to `api_status_message`, leaves `raw_feedback` untouched, and returns `{ "ok": true, "saved_status": "..." }`.

## Error stages

| `stage` | Meaning | Recommended handling |
|---|---|---|
| `auth` | Token missing, wrong, or not configured | Stop. Do not retry. Check `AS_LOOM_VIDEO_TOKEN` |
| `request` | Bad action, bad JSON body, missing `user_id` or email | Fix the request. Do not retry unchanged |
| `sheet` | Tab or column header not found, empty sheet | Stop and report to the sheet owner |
| `lookup` | `user_id` or `sheet_row` not found, duplicated, or mismatched | Re-fetch the row, then retry once with `sheet_row` |
| `validate` | Feedback JSON failed validation (details in message) | Fix the payload and resend |
| `lock` | Another write is in progress | Wait 3 to 5 seconds and retry, up to 3 times |
| `unexpected` | Anything else | Retry once, then stop and report |

## Gotchas

- Always check `ok`, never the HTTP status.
- Always send `sheet_row` on writes.
- Writes are locked server-side. Parallel writes can hit `lock` errors, so keep concurrency low.
- The token is in the URL for GET requests. Do not log full request URLs.
- After any Apps Script code change, the owner must redeploy a new version for the change to go live.
- Email lookups return every matching row, so handle `count > 1`.
