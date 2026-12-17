import "server-only";
import { loadLoomItem } from "@/lib/loom";
import { loomReportMarkdown } from "@/lib/loom-markdown";
import { errorCodeNote } from "@/lib/upstream";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * The .md download for one saved video report. The caller must already have checked who is asking,
 * and passes the email whose rows may be read.
 */
export async function loomMarkdownDownload(email: string, sheetRow: number): Promise<Response> {
  if (!Number.isInteger(sheetRow) || sheetRow < 1) {
    return new Response("Not found.", { status: 404, headers: NO_STORE });
  }

  const lookup = await loadLoomItem(email, sheetRow);
  if (lookup.state === "unavailable") {
    return new Response(`The video feedback service is unavailable right now. Try again in a moment.${errorCodeNote([lookup.error])}`, {
      status: 503,
      headers: NO_STORE,
    });
  }
  if (lookup.state === "missing" || lookup.item.resultOnly || !lookup.item.report) {
    return new Response("This report is not ready yet.", { status: 404, headers: NO_STORE });
  }

  return new Response(loomReportMarkdown(lookup.item.report), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="loom-report-${sheetRow}.md"`,
      ...NO_STORE,
    },
  });
}
