import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { LoomTrackReport } from "@/components/loom-track-report";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { loadLoomItems } from "@/lib/loom";
import { requireRole, STUDENT_LOGIN } from "@/lib/session";
import { errorCodeNote } from "@/lib/upstream";

// Reads the session cookie, so it must render per request.
export const instant = false;

export default async function StudentLoomListPage() {
  const session = await requireRole(["student"], STUDENT_LOGIN);
  const { items, error } = await loadLoomItems(session.email ?? "");

  const downloadHrefs = Object.fromEntries(items.map((item) => [item.sheetRow, `/report/loom/${item.sheetRow}/markdown`]));

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader title="Interview Feedback" />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-10 print:py-0">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Video interviews</p>
            <h2 className="font-heading text-2xl font-semibold tracking-tight">Video report</h2>
          </div>
          <Link href="/report" className="text-sm font-medium underline-offset-4 hover:underline">
            ← All interviews
          </Link>
        </div>

        {error ? (
          <Alert variant="destructive">
            <AlertTitle>We could not load your video interviews</AlertTitle>
            <AlertDescription>
              {error.message}
              {errorCodeNote([error])}
            </AlertDescription>
          </Alert>
        ) : items.length === 0 ? (
          <Alert>
            <AlertTitle>No video interview yet</AlertTitle>
            <AlertDescription>Your video feedback will appear here once you submit a video.</AlertDescription>
          </Alert>
        ) : (
          <LoomTrackReport items={items} downloadHrefs={downloadHrefs} />
        )}
      </main>
    </div>
  );
}
