"use server";

import { loadStudentRecord, type StudentRecord } from "@/lib/attempts";
import { recordReportEvent } from "@/lib/metrics";
import { requireRole, STUDENT_LOGIN } from "@/lib/session";
import { errorCodeNote } from "@/lib/upstream";

export type RefetchResult =
  | { record: StudentRecord; error?: undefined }
  | { record?: undefined; error: string };

/** Re-reads every track for the signed-in student. The email always comes from the session. */
export async function refetchStudentRecord(): Promise<RefetchResult> {
  const session = await requireRole(["student"], STUDENT_LOGIN);
  const email = session.email ?? "";
  await recordReportEvent(email, "REFETCH");
  const load = await loadStudentRecord(email);

  if (load.ok) return { record: load.record };
  if (load.reason === "not_found") {
    return { error: "Your feedback is no longer available for this email." };
  }
  return {
    error: `The feedback service is unavailable right now. Please try again shortly.${errorCodeNote(load.errors)}`,
  };
}
