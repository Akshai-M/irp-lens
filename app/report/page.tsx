import { AppHeader } from "@/components/app-header";
import { LoomCard } from "@/components/loom-card";
import { TrackCards } from "@/components/track-cards";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buildStudentRecord, loadStudentRecord, totalAttempts } from "@/lib/attempts";
import { loadLoomItems } from "@/lib/loom";
import { requireRole, STUDENT_LOGIN } from "@/lib/session";
import { errorCodeNote } from "@/lib/upstream";

// Reads the session cookie, so it must render per request.
export const instant = false;

export default async function StudentReportPage() {
  const session = await requireRole(["student"], STUDENT_LOGIN);
  const email = session.email ?? "";
  const [load, loom] = await Promise.all([loadStudentRecord(email), loadLoomItems(email)]);
  const loomItems = loom.items;
  // "Not found" means no Frontend or GenAI rows, which is an empty record, not an error.
  const record = load.ok
    ? load.record
    : load.reason === "not_found"
      ? buildStudentRecord({ frontend: [], genai: [] })
      : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader title="Interview Feedback" />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Your interviews</p>
          <h2 className="font-heading text-3xl font-semibold tracking-tight">Choose a report</h2>
          <p className="max-w-2xl text-base text-foreground/70">
            Each card shows your latest result and the score for every domain. Open a report to see its Latest and Best
            results, or your full History.
          </p>
        </div>

        {loomItems.length > 0 ? (
          <div className="grid gap-5">
            {loomItems.map((item) => (
              <LoomCard key={item.sheetRow} item={item} />
            ))}
          </div>
        ) : null}

        {loom.error ? (
          <Alert variant="destructive">
            <AlertTitle>We could not load your video interviews</AlertTitle>
            <AlertDescription>
              {loom.error.message}
              {errorCodeNote([loom.error])}
            </AlertDescription>
          </Alert>
        ) : null}

        {/* A student with no Frontend or GenAI rows still sees both cards, marked "No interview yet". */}
        {record ? (
          <>
            {load.ok && load.unavailable.length > 0 ? (
              <Alert>
                <AlertDescription>
                  Some feedback could not be loaded right now. Refresh the page in a moment to see all of it.
                  {errorCodeNote(load.errors)}
                </AlertDescription>
              </Alert>
            ) : null}
            {totalAttempts(record) === 0 && loomItems.length === 0 ? (
              <Alert>
                <AlertTitle>Your feedback is not available yet</AlertTitle>
                <AlertDescription>No interview feedback is linked to this email yet. Please check back later.</AlertDescription>
              </Alert>
            ) : null}
            <TrackCards record={record} hrefFor={(track) => `/report/${track}`} />
          </>
        ) : loomItems.length > 0 ? null : (
          <Alert variant="destructive">
            <AlertTitle>We could not load your feedback</AlertTitle>
            <AlertDescription>
              {`The feedback service is unavailable right now. Please refresh the page in a moment.${errorCodeNote(load.errors)}`}
            </AlertDescription>
          </Alert>
        )}
      </main>
    </div>
  );
}
