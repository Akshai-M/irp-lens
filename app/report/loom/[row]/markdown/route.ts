import { loomMarkdownDownload } from "@/lib/loom-download";
import { getSession } from "@/lib/session";

/** Downloads one saved video report as a Markdown file. Only the signed-in student's own rows are served. */
export async function GET(_request: Request, { params }: { params: Promise<{ row: string }> }) {
  const session = await getSession();
  if (!session || session.role !== "student") {
    return new Response("Sign in to download this report.", { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const { row } = await params;
  return loomMarkdownDownload(session.email ?? "", Number.parseInt(row, 10));
}
