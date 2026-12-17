import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { LoomReportView } from "@/components/loom-report";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { loadLoomItem } from "@/lib/loom";
import { requireRole, STUDENT_LOGIN } from "@/lib/session";
import { errorCodeNote } from "@/lib/upstream";

// Reads the session cookie, so it must render per request.
export const instant = false;

export default async function StudentLoomPage({ params }: { params: Promise<{ row: string }> }) {
  const { row } = await params;
  const sheetRow = Number.parseInt(row, 10);
  if (!Number.isInteger(sheetRow) || sheetRow < 1) notFound();

  const session = await requireRole(["student"], STUDENT_LOGIN);
  const lookup = await loadLoomItem(session.email ?? "", sheetRow);
  if (lookup.state === "missing") notFound();

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader title="Interview Feedback" />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-10 print:py-0">
        <div className="flex justify-end">
          <Link href="/report" className="text-sm font-medium underline-offset-4 hover:underline">
            ← All interviews
          </Link>
        </div>

        {lookup.state === "unavailable" ? (
          <Alert variant="destructive">
            <AlertTitle>We could not load your video</AlertTitle>
            <AlertDescription>
              The video feedback service is unavailable right now. Please refresh the page in a moment.
              {errorCodeNote([lookup.error])}
            </AlertDescription>
          </Alert>
        ) : lookup.item.resultOnly ? (
          <Alert>
            <AlertTitle>{lookup.item.resultOnly}</AlertTitle>
            <AlertDescription>
              {lookup.item.resultOnly === "Cleared"
                ? "You have cleared this video interview. No report is shown for it."
                : "This video interview is borderline. No report is shown for it."}
            </AlertDescription>
          </Alert>
        ) : lookup.item.report ? (
          <LoomReportView
            report={lookup.item.report}
            shareUrl={lookup.item.shareUrl}
            downloadHref={`/report/loom/${sheetRow}/markdown`}
          />
        ) : (
          <Alert>
            <AlertTitle>Your report is being prepared</AlertTitle>
            <AlertDescription>
              Your feedback will appear here once it is ready. Please check back later.
            </AlertDescription>
          </Alert>
        )}
      </main>
    </div>
  );
}
