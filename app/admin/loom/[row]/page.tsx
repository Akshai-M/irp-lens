import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { LoomReportView } from "@/components/loom-report";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { EMAIL_PATTERN } from "@/lib/feedback";
import { loadLoomItem } from "@/lib/loom";
import { ADMIN_LOGIN, requireRole } from "@/lib/session";
import { errorCodeNote } from "@/lib/upstream";

// Reads the session cookie, so it must render per request.
export const instant = false;

export default async function AdminLoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ row: string }>;
  searchParams: Promise<{ email?: string }>;
}) {
  await requireRole(["admin", "admin_view"], ADMIN_LOGIN);

  const { row } = await params;
  const sheetRow = Number.parseInt(row, 10);
  if (!Number.isInteger(sheetRow) || sheetRow < 1) notFound();

  const email = ((await searchParams).email ?? "").trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) notFound();

  const lookup = await loadLoomItem(email, sheetRow);
  if (lookup.state === "missing") notFound();

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader title="IRP Assessment Report" />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-10 print:py-0">
        <div className="flex justify-end">
          <Link
            href={`/admin?email=${encodeURIComponent(email)}`}
            className="text-sm font-medium underline-offset-4 hover:underline"
          >
            ← Back to student
          </Link>
        </div>

        {lookup.state === "unavailable" ? (
          <Alert variant="destructive">
            <AlertTitle>We could not load this video</AlertTitle>
            <AlertDescription>
              The video feedback service is unavailable right now. Please refresh the page in a moment.
              {errorCodeNote([lookup.error])}
            </AlertDescription>
          </Alert>
        ) : lookup.item.report ? (
          <LoomReportView
            report={lookup.item.report}
            shareUrl={lookup.item.shareUrl}
            downloadHref={`/admin/loom/${sheetRow}/markdown?email=${encodeURIComponent(email)}`}
          />
        ) : (
          <Alert>
            <AlertTitle>The report is being prepared</AlertTitle>
            <AlertDescription>It will appear here once it is saved.</AlertDescription>
          </Alert>
        )}
      </main>
    </div>
  );
}
