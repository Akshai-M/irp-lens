import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, ChevronDown, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  PAGE_SIZE,
  type LoginOutcomeKey,
  type NotOpenedStudentRow,
  type NotSignedInRow,
  type UserMetrics,
} from "@/lib/metrics";

export type ListState = {
  /** Which dropdown is open, taken from the URL. */
  open: "never" | "unopened" | null;
  page: number;
  notSignedIn: { total: number; rows: NotSignedInRow[] } | null;
  notOpened: { total: number; rows: NotOpenedStudentRow[] } | null;
};

const number = new Intl.NumberFormat("en-IN");

const OUTCOME_LABELS: Record<LoginOutcomeKey, string> = {
  SUCCESS: "Signed in",
  NOT_FOUND: "No feedback found for email",
  UNAVAILABLE: "Feedback service unavailable",
  NOT_CONFIGURED: "Feedback service not configured",
  INVALID_EMAIL: "Invalid email entered",
};

function formatDateTime(date: Date): string {
  return date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function percent(part: number, whole: number): string {
  if (whole === 0) return "0%";
  return `${Math.round((part / whole) * 100)}%`;
}

function StatCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card size="sm">
      <CardContent className="space-y-1 pt-4">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="font-mono text-3xl font-semibold">{value}</p>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

function SectionCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-xl font-semibold">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="border-t">{children}</div>
      </CardContent>
    </Card>
  );
}

function Pager({ listKey, page, total }: { listKey: "never" | "unopened"; page: number; total: number }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (target: number) => `/admin?list=${listKey}&page=${target}`;
  return (
    <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm">
      <span className="text-muted-foreground">
        Page {Math.min(page, pages)} of {number.format(pages)}
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link href={href(page + 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            Next
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/** A native dropdown (details/summary). It opens from the URL so pagination keeps it open. */
function Dropdown({ title, count, open, children }: { title: string; count: number; open: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-3">
          {title}
          <Badge variant="secondary" className="font-mono">
            {number.format(count)}
          </Badge>
        </span>
        <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t">{children}</div>
    </details>
  );
}

/** Admin-only user matrix: enrolment, sign-ins, activity and report engagement, all read from the database. */
export function UserMetricsPanel({ metrics, lists }: { metrics: UserMetrics; lists: ListState }) {
  const activationRate = percent(metrics.enrolledSignedIn, metrics.enrolled);
  const returningRate = percent(metrics.returningStudents, metrics.signedIn);

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">User matrix</p>
        <h2 className="font-heading text-3xl font-semibold tracking-tight">Student activity</h2>
        <p className="max-w-2xl text-base text-foreground/70">
          Enrolment from the junior cohort sheet, with sign-ins and report activity since tracking started.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Enrolled" value={number.format(metrics.enrolled)} hint="Rows in the enrolment sheet" />
        <StatCard
          label="Signed in"
          value={number.format(metrics.enrolledSignedIn)}
          hint={`${activationRate} of enrolled have signed in`}
        />
        <StatCard
          label="Never signed in"
          value={number.format(metrics.neverSignedIn)}
          hint="Enrolled UIDs with no sign-in yet"
        />
        <StatCard
          label="Not opened a report"
          value={number.format(metrics.notOpenedStudents)}
          hint="Signed in but never opened a track"
        />
        <StatCard label="Active (24 hours)" value={number.format(metrics.activeLast24Hours)} hint="Signed in during the last day" />
        <StatCard label="Active (7 days)" value={number.format(metrics.activeLast7Days)} hint="Signed in during the last week" />
        <StatCard label="New (7 days)" value={number.format(metrics.newLast7Days)} hint="First sign-in this week" />
        <StatCard label="Returning" value={returningRate} hint={`${number.format(metrics.returningStudents)} signed in more than once`} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Report views" value={number.format(metrics.reportViews)} hint="Track reports opened" />
        <StatCard label="Viewers" value={number.format(metrics.viewers)} hint="Students who opened at least one report" />
        <StatCard label="Attempt opens" value={number.format(metrics.attemptOpens)} hint="History entries opened" />
        <StatCard label="Downloads" value={number.format(metrics.downloads)} hint="Markdown downloads" />
        <StatCard label="Refetches" value={number.format(metrics.refetches)} hint="Refetch button presses" />
        <StatCard label="Mentor clicks" value={number.format(metrics.mentorClicks)} hint="Connect with Mentor clicks" />
        <StatCard label="Time on report" value={`${number.format(metrics.activeMinutes)} min`} hint="Visible time, all students" />
        <StatCard label="Sign-ins" value={number.format(metrics.totalLogins)} hint="All successful student logins" />
      </div>

      <div className="space-y-3">
        <Dropdown
          title="Enrolled but never signed in"
          count={metrics.neverSignedIn}
          open={lists.open === "never"}
        >
          {lists.notSignedIn && lists.notSignedIn.rows.length > 0 ? (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>UID</TableHead>
                    <TableHead>YOG</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lists.notSignedIn.rows.map((row) => (
                    <TableRow key={row.uid}>
                      <TableCell className="font-mono text-xs">{row.uid}</TableCell>
                      <TableCell>{row.yog}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pager listKey="never" page={lists.page} total={lists.notSignedIn.total} />
            </>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">Everyone in the enrolment sheet has signed in.</p>
          )}
        </Dropdown>

        <Dropdown
          title="Signed in but never opened a report"
          count={metrics.notOpenedStudents}
          open={lists.open === "unopened"}
        >
          {lists.notOpened && lists.notOpened.rows.length > 0 ? (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>UID</TableHead>
                    <TableHead>Last sign-in</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lists.notOpened.rows.map((row) => (
                    <TableRow key={row.email}>
                      <TableCell className="max-w-[16rem] truncate font-medium">{row.email}</TableCell>
                      <TableCell className="font-mono text-xs">{row.uids.join(", ") || "—"}</TableCell>
                      <TableCell>{formatDateTime(row.lastLoginAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pager listKey="unopened" page={lists.page} total={lists.notOpened.total} />
            </>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">Every signed-in student has opened a report.</p>
          )}
        </Dropdown>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="By track" description="Who opened each track, and what they did there.">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Track</TableHead>
                <TableHead className="text-right">Viewers</TableHead>
                <TableHead className="text-right">Views</TableHead>
                <TableHead className="text-right">Attempt opens</TableHead>
                <TableHead className="text-right">Downloads</TableHead>
                <TableHead className="text-right">Minutes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {metrics.tracks.map((track) => (
                <TableRow key={track.id}>
                  <TableCell className="font-medium">{track.label}</TableCell>
                  <TableCell className="text-right font-mono">{number.format(track.uniqueViewers)}</TableCell>
                  <TableCell className="text-right font-mono">{number.format(track.reportViews)}</TableCell>
                  <TableCell className="text-right font-mono">{number.format(track.attemptOpens)}</TableCell>
                  <TableCell className="text-right font-mono">{number.format(track.downloads)}</TableCell>
                  <TableCell className="text-right font-mono">{number.format(track.activeMinutes)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </SectionCard>

        <SectionCard title="Sign-in outcomes" description="Every sign-in attempt, including the ones that failed.">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Outcome</TableHead>
                <TableHead className="text-right">Last 7 days</TableHead>
                <TableHead className="text-right">All time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(Object.keys(OUTCOME_LABELS) as LoginOutcomeKey[]).map((key) => (
                <TableRow key={key}>
                  <TableCell className="font-medium">{OUTCOME_LABELS[key]}</TableCell>
                  <TableCell className="text-right font-mono">{number.format(metrics.loginOutcomes.last7Days[key])}</TableCell>
                  <TableCell className="text-right font-mono">{number.format(metrics.loginOutcomes.allTime[key])}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </SectionCard>
      </div>

      <SectionCard title="Recent sign-ins" description="The ten students who signed in most recently.">
        {metrics.recentStudents.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No student has signed in yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Last sign-in</TableHead>
                <TableHead className="text-right">Sign-ins</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {metrics.recentStudents.map((student) => (
                <TableRow key={student.email}>
                  <TableCell className="max-w-[14rem] truncate font-medium">{student.email}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <CalendarDays aria-hidden className="size-3.5" />
                      {formatDateTime(student.lastLoginAt)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge variant="secondary" className="font-mono">
                      {student.loginCount}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Users aria-hidden className="size-3.5" />
        Admin searches are not counted in these metrics.
      </p>
    </section>
  );
}
