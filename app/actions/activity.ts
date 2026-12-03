"use server";

import { trackById } from "@/lib/config";
import { recordActiveTime, recordReportEvent } from "@/lib/metrics";
import { getSession } from "@/lib/session";

/**
 * Student activity hooks. Each one checks the session itself and does nothing for admins or signed-out visitors,
 * so admin browsing is never counted.
 */

const TRACKED_KINDS = ["ATTEMPT_OPEN", "DOWNLOAD"] as const;

export async function logReportEvent(input: {
  kind: (typeof TRACKED_KINDS)[number];
  trackId: string;
  attemptId?: string;
}): Promise<void> {
  const session = await getSession();
  if (session?.role !== "student" || !session.email) return;
  const track = trackById(input.trackId);
  if (!track || !(TRACKED_KINDS as readonly string[]).includes(input.kind)) return;
  const attemptId = input.attemptId?.slice(0, 64);
  await recordReportEvent(session.email, input.kind, { trackId: track.id, attemptId });
}

export async function logActiveTime(viewId: string, seconds: number): Promise<void> {
  const session = await getSession();
  if (session?.role !== "student" || !session.email) return;
  if (typeof viewId !== "string" || viewId.length > 64 || typeof seconds !== "number") return;
  await recordActiveTime(session.email, viewId, seconds);
}

export async function logMentorClick(): Promise<void> {
  const session = await getSession();
  if (session?.role !== "student" || !session.email) return;
  await recordReportEvent(session.email, "MENTOR_CLICK");
}
