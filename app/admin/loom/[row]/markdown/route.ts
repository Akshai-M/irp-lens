import { loomMarkdownDownload } from "@/lib/loom-download";
import { EMAIL_PATTERN } from "@/lib/feedback";
import { getSession } from "@/lib/session";

/** Admin download of one student's saved video report. The student's email is passed in the query string. */
export async function GET(request: Request, { params }: { params: Promise<{ row: string }> }) {
  const session = await getSession();
  if (!session || (session.role !== "admin" && session.role !== "admin_view")) {
    return new Response("Sign in to download this report.", { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const email = (new URL(request.url).searchParams.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    return new Response("Enter a valid email address.", { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const { row } = await params;
  return loomMarkdownDownload(email, Number.parseInt(row, 10));
}
