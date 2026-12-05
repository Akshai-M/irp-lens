import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { LoomPlayer } from "@/components/loom-player";
import { LoomReportView } from "@/components/loom-report";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { loadLoomItem } from "@/lib/loom";
import { requireRole, STUDENT_LOGIN } from "@/lib/session";
import { cn } from "@/lib/utils";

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
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Video interview</p>
            <h2 className="font-heading text-2xl font-semibold tracking-tight">
              {lookup.state === "found" && lookup.item.report?.student.project
                ? lookup.item.report.student.project
                : "Your video"}
            </h2>
          </div>
          <Link href="/report" className="text-sm font-medium underline-offset-4 hover:underline">
            ← All interviews
          </Link>
        </div>

        {lookup.state === "unavailable" ? (
          <Alert variant="destructive">
            <AlertTitle>We could not load your video</AlertTitle>
            <AlertDescription>The feedback service is unavailable right now. Please refresh the page in a moment.</AlertDescription>
          </Alert>
        ) : (
          <>
            <LoomPlayer
              embedUrl={lookup.item.embedUrl}
              title={lookup.item.report?.student.project || "Video interview"}
            />

            {lookup.item.shareUrl ? (
              <a
                href={lookup.item.shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-fit")}
              >
                Open on Loom
              </a>
            ) : null}

            {lookup.item.report ? (
              <LoomReportView report={lookup.item.report} />
            ) : (
              <Alert>
                <AlertTitle>Your report is being prepared</AlertTitle>
                <AlertDescription>
                  Your feedback will appear here once it is ready. Please check back later.
                </AlertDescription>
              </Alert>
            )}
          </>
        )}
      </main>
    </div>
  );
}
