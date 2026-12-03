import "server-only";
import { prisma } from "@/lib/db";
import { TRACKS, type TrackId } from "@/lib/config";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** A heartbeat counts at most this many seconds, so one call cannot inflate the total. */
const MAX_SECONDS_PER_BEAT = 60;

export const PAGE_SIZE = 50;

export type LoginOutcomeKey = "SUCCESS" | "NOT_FOUND" | "UNAVAILABLE" | "NOT_CONFIGURED" | "INVALID_EMAIL";
export type ReportEventKey = "ATTEMPT_OPEN" | "DOWNLOAD" | "REFETCH" | "MENTOR_CLICK";

const LOGIN_OUTCOMES: LoginOutcomeKey[] = ["SUCCESS", "NOT_FOUND", "UNAVAILABLE", "NOT_CONFIGURED", "INVALID_EMAIL"];

/** Records any sign-in attempt, including failures. Never blocks the login. */
export async function recordLoginAttempt(email: string | null, outcome: Exclude<LoginOutcomeKey, "SUCCESS">): Promise<void> {
  try {
    await prisma.loginEvent.create({ data: { email, outcome } });
  } catch (error) {
    console.error("Could not record login attempt", error);
  }
}

/**
 * Records a successful sign-in and links the student's enrolment UIDs (from their feedback rows).
 * Failures are logged and never block the student from logging in.
 */
export async function recordStudentLogin(email: string, uids: string[]): Promise<void> {
  const now = new Date();
  try {
    const student = await prisma.student.upsert({
      where: { email },
      create: { email, firstLoginAt: now, lastLoginAt: now, loginCount: 1 },
      update: { lastLoginAt: now, loginCount: { increment: 1 } },
      select: { id: true },
    });
    if (uids.length > 0) {
      await prisma.enrolment.updateMany({
        where: { uid: { in: uids }, studentId: null },
        data: { studentId: student.id },
      });
    }
    await prisma.loginEvent.create({ data: { email, outcome: "SUCCESS" } });
  } catch (error) {
    console.error("Could not record student login", error);
  }
}

/** Records that a student opened a track report. Returns the view id so time on page can be added later. */
export async function recordReportView(email: string, trackId: TrackId): Promise<string | null> {
  try {
    const view = await prisma.reportView.create({
      data: { student: { connect: { email } }, trackId },
      select: { id: true },
    });
    return view.id;
  } catch (error) {
    console.error("Could not record report view", error);
    return null;
  }
}

/** Adds time the report tab was visible. Only the student who owns the view can add to it. */
export async function recordActiveTime(email: string, viewId: string, seconds: number): Promise<void> {
  const safe = Math.min(Math.max(Math.round(seconds), 0), MAX_SECONDS_PER_BEAT);
  if (safe === 0) return;
  try {
    await prisma.reportView.updateMany({
      where: { id: viewId, student: { email } },
      data: { activeSeconds: { increment: safe } },
    });
  } catch (error) {
    console.error("Could not record active time", error);
  }
}

/** Records an attempt open, download, refetch or mentor click. */
export async function recordReportEvent(
  email: string,
  kind: ReportEventKey,
  details: { trackId?: TrackId; attemptId?: string } = {},
): Promise<void> {
  try {
    await prisma.reportEvent.create({
      data: {
        student: { connect: { email } },
        kind,
        trackId: details.trackId ?? null,
        attemptId: details.attemptId ?? null,
      },
    });
  } catch (error) {
    console.error("Could not record report event", error);
  }
}

export type TrackMetric = {
  id: TrackId;
  label: string;
  reportViews: number;
  uniqueViewers: number;
  attemptOpens: number;
  downloads: number;
  activeMinutes: number;
};

export type RecentStudent = {
  email: string;
  lastLoginAt: Date;
  loginCount: number;
};

export type UserMetrics = {
  // Enrolment sheet
  enrolled: number;
  enrolledSignedIn: number;
  neverSignedIn: number;
  // Students
  signedIn: number;
  newLast7Days: number;
  activeLast24Hours: number;
  activeLast7Days: number;
  returningStudents: number;
  notOpenedStudents: number;
  // Sign-ins
  totalLogins: number;
  loginOutcomes: { last7Days: Record<LoginOutcomeKey, number>; allTime: Record<LoginOutcomeKey, number> };
  // Report activity
  reportViews: number;
  viewers: number;
  attemptOpens: number;
  downloads: number;
  refetches: number;
  mentorClicks: number;
  activeMinutes: number;
  tracks: TrackMetric[];
  recentStudents: RecentStudent[];
};

function emptyOutcomes(): Record<LoginOutcomeKey, number> {
  return Object.fromEntries(LOGIN_OUTCOMES.map((key) => [key, 0])) as Record<LoginOutcomeKey, number>;
}

/** Counts for the admin user matrix. All reads go through Prisma. */
export async function getUserMetrics(): Promise<UserMetrics> {
  const now = Date.now();
  const since24h = new Date(now - DAY);
  const since7d = new Date(now - 7 * DAY);

  const [
    enrolments,
    signedIn,
    newLast7Days,
    activeLast24Hours,
    activeLast7Days,
    returningStudents,
    notOpenedStudents,
    viewers,
    loginTotals,
    outcomesAllTime,
    outcomesLast7Days,
    viewsByTrack,
    viewersByTrack,
    eventsByTrack,
    eventTotals,
    activeByTrack,
    activeTotal,
    recentStudents,
  ] = await Promise.all([
    prisma.enrolment.findMany({ select: { studentId: true } }),
    prisma.student.count(),
    prisma.student.count({ where: { firstLoginAt: { gte: since7d } } }),
    prisma.student.count({ where: { lastLoginAt: { gte: since24h } } }),
    prisma.student.count({ where: { lastLoginAt: { gte: since7d } } }),
    prisma.student.count({ where: { loginCount: { gt: 1 } } }),
    prisma.student.count({ where: { reportViews: { none: {} } } }),
    prisma.student.count({ where: { reportViews: { some: {} } } }),
    prisma.student.aggregate({ _sum: { loginCount: true } }),
    prisma.loginEvent.groupBy({ by: ["outcome"], _count: { _all: true } }),
    prisma.loginEvent.groupBy({ by: ["outcome"], where: { createdAt: { gte: since7d } }, _count: { _all: true } }),
    prisma.reportView.groupBy({ by: ["trackId"], _count: { _all: true } }),
    prisma.reportView.groupBy({ by: ["trackId", "studentId"] }),
    prisma.reportEvent.groupBy({ by: ["trackId", "kind"], where: { trackId: { not: null } }, _count: { _all: true } }),
    prisma.reportEvent.groupBy({ by: ["kind"], _count: { _all: true } }),
    prisma.reportView.groupBy({ by: ["trackId"], _sum: { activeSeconds: true } }),
    prisma.reportView.aggregate({ _sum: { activeSeconds: true } }),
    prisma.student.findMany({
      orderBy: { lastLoginAt: "desc" },
      take: 10,
      select: { email: true, lastLoginAt: true, loginCount: true },
    }),
  ]);

  const outcomeCounts = (rows: { outcome: LoginOutcomeKey; _count: { _all: number } }[]) => {
    const counts = emptyOutcomes();
    for (const row of rows) counts[row.outcome] = row._count._all;
    return counts;
  };
  const eventCount = (kind: ReportEventKey) => eventTotals.find((row) => row.kind === kind)?._count._all ?? 0;
  const eventsFor = (trackId: TrackId, kind: ReportEventKey) =>
    eventsByTrack.find((row) => row.trackId === trackId && row.kind === kind)?._count._all ?? 0;

  const tracks: TrackMetric[] = TRACKS.map((track) => ({
    id: track.id,
    label: track.label,
    reportViews: viewsByTrack.find((row) => row.trackId === track.id)?._count._all ?? 0,
    uniqueViewers: viewersByTrack.filter((row) => row.trackId === track.id).length,
    attemptOpens: eventsFor(track.id, "ATTEMPT_OPEN"),
    downloads: eventsFor(track.id, "DOWNLOAD"),
    activeMinutes: Math.round((activeByTrack.find((row) => row.trackId === track.id)?._sum.activeSeconds ?? 0) / 60),
  }));

  const enrolled = enrolments.length;
  const enrolledSignedIn = enrolments.filter((row) => row.studentId !== null).length;

  return {
    enrolled,
    enrolledSignedIn,
    neverSignedIn: enrolled - enrolledSignedIn,
    signedIn,
    newLast7Days,
    activeLast24Hours,
    activeLast7Days,
    returningStudents,
    notOpenedStudents,
    totalLogins: loginTotals._sum.loginCount ?? 0,
    loginOutcomes: {
      last7Days: outcomeCounts(outcomesLast7Days as { outcome: LoginOutcomeKey; _count: { _all: number } }[]),
      allTime: outcomeCounts(outcomesAllTime as { outcome: LoginOutcomeKey; _count: { _all: number } }[]),
    },
    reportViews: tracks.reduce((sum, track) => sum + track.reportViews, 0),
    viewers,
    attemptOpens: eventCount("ATTEMPT_OPEN"),
    downloads: eventCount("DOWNLOAD"),
    refetches: eventCount("REFETCH"),
    mentorClicks: eventCount("MENTOR_CLICK"),
    activeMinutes: Math.round((activeTotal._sum.activeSeconds ?? 0) / 60),
    tracks,
    recentStudents,
  };
}

export type NotSignedInRow = { uid: string; yog: number };
export type NotOpenedStudentRow = { email: string; lastLoginAt: Date; uids: string[] };

/** Enrolled UIDs that have never signed in. Paged, so the list stays fast as the cohort grows. */
export async function getNotSignedInEnrolments(page: number): Promise<{ total: number; rows: NotSignedInRow[] }> {
  const where = { studentId: null };
  const [total, rows] = await Promise.all([
    prisma.enrolment.count({ where }),
    prisma.enrolment.findMany({
      where,
      orderBy: { uid: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { uid: true, yog: true },
    }),
  ]);
  return { total, rows };
}

/** Students who signed in but have never opened a track report. Paged. */
export async function getSignedInNotOpened(page: number): Promise<{ total: number; rows: NotOpenedStudentRow[] }> {
  const where = { reportViews: { none: {} } };
  const [total, students] = await Promise.all([
    prisma.student.count({ where }),
    prisma.student.findMany({
      where,
      orderBy: { lastLoginAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { email: true, lastLoginAt: true, enrolments: { select: { uid: true } } },
    }),
  ]);
  return {
    total,
    rows: students.map((student) => ({
      email: student.email,
      lastLoginAt: student.lastLoginAt,
      uids: student.enrolments.map((enrolment) => enrolment.uid),
    })),
  };
}
