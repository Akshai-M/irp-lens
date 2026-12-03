import type { TrackId } from "@/lib/config";
import type { SheetRow } from "@/lib/feedback";
import frontend9ac from "@/data/legacy-feedback/frontend-9ac8bc94.json";

/**
 * Reports that were written by hand, outside the feedback sheet. Each file is one report, placed under the track it belongs to.
 * A report is shown to the student whose candidate_email matches. If the sheet already has a row with the same UID,
 * the sheet row wins, so one attempt never appears twice.
 */
type LegacyReport = {
  report_meta: { uid: string; candidate_name: string; candidate_email: string; track: string; interview_date: string };
  [key: string]: unknown;
};

const LEGACY_REPORTS: { trackId: TrackId; report: LegacyReport }[] = [
  { trackId: "frontend", report: frontend9ac as LegacyReport },
];

/** Returns the stored reports for one student, shaped like sheet rows so the same report code can read them. */
export function legacyRowsFor(email: string): Partial<Record<TrackId, SheetRow[]>> {
  const rows: Partial<Record<TrackId, SheetRow[]>> = {};
  for (const { trackId, report } of LEGACY_REPORTS) {
    const meta = report.report_meta;
    if (meta.candidate_email.trim().toLowerCase() !== email) continue;
    rows[trackId] = [
      ...(rows[trackId] ?? []),
      {
        UID: meta.uid,
        "Candidate Name": meta.candidate_name,
        "Candidate Email": meta.candidate_email,
        Round: meta.track,
        Date: meta.interview_date,
        raw_feedback: report,
      },
    ];
  }
  return rows;
}
