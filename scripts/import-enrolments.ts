/**
 * Loads the junior cohort enrolment sheet into the Enrolment table.
 *
 * Usage: npm run db:import-enrolments -- "/path/to/Enrolment_Plan.csv"
 *
 * Only the UID and yog columns are read. Other columns in the sheet are ignored.
 * Safe to re-run: rows are upserted by UID. Sign-in links (studentId) are never changed by an import.
 */
import { config } from "dotenv";
import { readFileSync } from "node:fs";

config({ path: ".env.local" });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BATCH = 200;
const TRANSACTION_TIMEOUT_MS = 60_000;

type EnrolmentRow = {
  uid: string;
  yog: number;
};

function parseCsv(text: string): EnrolmentRow[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  const header = lines[0].split(",").map((cell) => cell.trim().toLowerCase());
  const column = (name: string) => header.indexOf(name);
  const [uidCol, yogCol] = ["uid", "yog"].map(column);
  if (uidCol === -1 || yogCol === -1) {
    throw new Error(`CSV header must contain UID and yog. Found: ${header.join(", ")}`);
  }

  const rows: EnrolmentRow[] = [];
  const problems: string[] = [];
  lines.slice(1).forEach((line, index) => {
    const cells = line.split(",").map((cell) => cell.trim());
    const uid = cells[uidCol] ?? "";
    const yog = Number.parseInt(cells[yogCol] ?? "", 10);
    const lineNo = index + 2;

    if (!UUID.test(uid)) problems.push(`line ${lineNo}: invalid UID`);
    else if (Number.isNaN(yog)) problems.push(`line ${lineNo}: invalid yog`);
    else rows.push({ uid: uid.toLowerCase(), yog });
  });

  if (problems.length > 0) {
    throw new Error(`${problems.length} bad row(s). First few:\n${problems.slice(0, 5).join("\n")}`);
  }
  return rows;
}

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error('Pass the CSV path: npm run db:import-enrolments -- "/path/to/file.csv"');

  const rows = parseCsv(readFileSync(path, "utf8"));
  const uids = new Set(rows.map((row) => row.uid));
  if (uids.size !== rows.length) throw new Error("The CSV has duplicate UIDs. Fix the file and run again.");

  // Imported after dotenv so DATABASE_URL is set when the client is created.
  const { prisma } = await import("@/lib/db");
  let written = 0;
  for (let start = 0; start < rows.length; start += BATCH) {
    const batch = rows.slice(start, start + BATCH);
    await prisma.$transaction(
      batch.map((row) =>
        prisma.enrolment.upsert({
          where: { uid: row.uid },
          create: row,
          update: { yog: row.yog },
        }),
      ),
      { timeout: TRANSACTION_TIMEOUT_MS },
    );
    written += batch.length;
    console.log(`Imported ${written} / ${rows.length}`);
  }

  const total = await prisma.enrolment.count();
  console.log(`Done. ${rows.length} rows read from the sheet. ${total} enrolments now in the database.`);
  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
