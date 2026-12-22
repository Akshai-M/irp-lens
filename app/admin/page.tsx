import type { ReactNode } from "react";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { LoomTrackReport } from "@/components/loom-track-report";
import { SearchForm } from "@/components/search-form";
import { TrackCards } from "@/components/track-cards";
import { TrackReport } from "@/components/track-report";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { loadStudentRecord, totalAttempts } from "@/lib/attempts";
import { getNotSignedInEnrolments, getSignedInNotOpened, getUserMetrics, type UserMetrics } from "@/lib/metrics";
import { UserMetricsPanel, type ListState } from "@/components/user-metrics";
import { EMAIL_PATTERN } from "@/lib/feedback";
import { trackById } from "@/lib/config";
import { loadLoomItems } from "@/lib/loom";
import { ADMIN_LOGIN, requireRole } from "@/lib/session";
import { errorCodeNote } from "@/lib/upstream";

// Reads the session cookie, so it must render per request.
export const instant = false;

type SearchParams = Promise<{ email?: string; track?: string; list?: string; page?: string }>;

function lookupHref(email: string, track?: string): string {
  const params = new URLSearchParams({ email });
  if (track) params.set("track", track);
  return `/admin?${params.toString()}`;
}

type MetricsResult = { ok: true; metrics: UserMetrics; lists: ListState } | { ok: false; error: string };

/** Loads the user matrix. The open dropdown's rows are loaded too, one page at a time. */
async function loadMetrics(open: ListState["open"], page: number): Promise<MetricsResult> {
  try {
    const [metrics, notSignedIn, notOpened] = await Promise.all([
      getUserMetrics(),
      open === "never" ? getNotSignedInEnrolments(page) : null,
      open === "unopened" ? getSignedInNotOpened(page) : null,
    ]);
    return { ok: true, metrics, lists: { open, page, notSignedIn, notOpened } };
  } catch (error) {
    console.error("Could not load user metrics", error);
    return { ok: false, error: "The database could not be read. Check DATABASE_URL and try again." };
  }
}

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireRole(["admin", "admin_view"], ADMIN_LOGIN);
  const { email: rawEmail, track: rawTrack, list: rawList, page: rawPage } = await searchParams;
  const email = (rawEmail ?? "").trim().toLowerCase();
  const track = trackById(rawTrack ?? "");
  const open: ListState["open"] = rawList === "never" ? "never" : rawList === "unopened" ? "unopened" : null;
  const page = Math.max(1, Number.parseInt(rawPage ?? "1", 10) || 1);

  const metrics = session.role === "admin" ? await loadMetrics(open, page) : null;

  const validEmail = email && EMAIL_PATTERN.test(email) ? email : "";
  const loom =
    validEmail && !track ? await loadLoomItems(validEmail) : { items: [], error: null };
  const loomItems = loom.items;
  const loomError = loom.error ? (
    <Alert variant="destructive">
      <AlertTitle>Video interviews could not be loaded</AlertTitle>
      <AlertDescription>
        {loom.error.message}
        {errorCodeNote([loom.error])}
      </AlertDescription>
    </Alert>
  ) : null;
  const loomSection =
    loomItems.length > 0 ? (
      <div className="space-y-4">
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Video interviews</p>
          <h2 className="font-heading text-2xl font-semibold tracking-tight">{validEmail}</h2>
        </div>
        <LoomTrackReport
          items={loomItems}
          downloadHrefs={Object.fromEntries(
            loomItems.map((item) => [
              item.sheetRow,
              `/admin/loom/${item.sheetRow}/markdown?email=${encodeURIComponent(validEmail)}`,
            ]),
          )}
        />
      </div>
    ) : loomError;

  let body: ReactNode = null;
  if (email) {
    if (!EMAIL_PATTERN.test(email)) {
      body = (
        <Alert variant="destructive">
          <AlertDescription>Enter a valid email address.</AlertDescription>
        </Alert>
      );
    } else {
      const load = await loadStudentRecord(email);
      if (!load.ok) {
        // Video interviews can exist without any sheet feedback, so the alert only shows when there are none.
        body =
          loomItems.length > 0 ? null : (
            <Alert variant={load.reason === "not_found" ? "default" : "destructive"}>
              <AlertDescription>
                {load.reason === "not_found"
                  ? "No interview feedback was found for this email."
                  : `The feedback service is unavailable right now. Please try again shortly.${errorCodeNote(load.errors)}`}
              </AlertDescription>
            </Alert>
          );
      } else if (track) {
        const attempts = load.record[track.id];
        body = (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground">{track.label}</p>
                <h2 className="font-heading text-2xl font-semibold tracking-tight">{email}</h2>
              </div>
              <Link href={lookupHref(email)} className="text-sm font-medium underline-offset-4 hover:underline">
                ← All interviews
              </Link>
            </div>
            {attempts.length === 0 ? (
              <Alert>
                <AlertDescription>This student has no {track.label} interview yet.</AlertDescription>
              </Alert>
            ) : (
              <TrackReport key={`${email}-${track.id}`} trackId={track.id} initialAttempts={attempts} />
            )}
          </div>
        );
      } else {
        body = (
          <div className="space-y-6">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">{email}</p>
              <h2 className="font-heading text-3xl font-semibold tracking-tight">Choose a report</h2>
              <p className="max-w-2xl text-base text-foreground/70">
                Each card shows the latest result and the score for every domain. Open a report to see its Latest and
                Best results, or the full History.
              </p>
            </div>
            {load.unavailable.length > 0 ? (
              <Alert>
                <AlertDescription>Some feedback could not be loaded right now. Search again in a moment.</AlertDescription>
              </Alert>
            ) : null}
            {totalAttempts(load.record) === 0 && loomItems.length === 0 ? (
              <Alert>
                <AlertDescription>No interview feedback was found for this email.</AlertDescription>
              </Alert>
            ) : null}
            <TrackCards record={load.record} hrefFor={(id) => lookupHref(email, id)} />
          </div>
        );
      }
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader title="IRP Assessment Report" />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-8 sm:px-6 sm:py-10 print:py-0">
        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-xl font-semibold">Student reports</CardTitle>
            <CardDescription className="text-base text-foreground/70">
              Search by a student&apos;s interview email to view their feedback.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SearchForm defaultValue={email} />
          </CardContent>
        </Card>

        {loomSection}
        {body}

        {metrics?.ok ? <UserMetricsPanel metrics={metrics.metrics} lists={metrics.lists} /> : null}
        {metrics && !metrics.ok ? (
          <Alert variant="destructive">
            <AlertTitle>User matrix unavailable</AlertTitle>
            <AlertDescription>{metrics.error}</AlertDescription>
          </Alert>
        ) : null}
      </main>
    </div>
  );
}
