import { timePlanFor } from "@/lib/loom-time-plan";
import type { LoomReport } from "@/lib/loom";

/** Keeps one table cell on one line and stops pipes from breaking the table. */
const cell = (value: string) => value.replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();

/** The full report as Markdown, for the student to download. */
export function loomReportMarkdown(report: LoomReport): string {
  const { student, result, summary } = report;
  const out: string[] = [];

  out.push(`# ${student.academyUserId || "Video interview report"}`, "");
  out.push(student.name || "Name not stated", "");
  if (student.loomUrl) out.push(`[Watch Loom video](${student.loomUrl})`, "");

  out.push("## Result", "");
  if (report.evaluationFound) {
    out.push(`**${result.totalScore} / ${result.maxScore}** · ${result.status}`, "");
  } else {
    out.push("**Evaluation not found.** No marks are shown for this video.", "");
  }

  if (report.redFlags.length > 0) {
    out.push("## Red flags", "");
    for (const item of report.redFlags) {
      out.push(`- **${item.flag}**${item.explanation ? `: ${item.explanation}` : ""}`);
      if (item.action) out.push(`  - What to do: ${item.action}`);
    }
    out.push("");
  }

  if (summary.overallFeedback) {
    out.push("## Overall feedback", "", summary.overallFeedback, "");
  }
  out.push("## Strengths", "");
  if (summary.strengths.length > 0) {
    for (const item of summary.strengths) out.push(`- ${item}`);
  } else {
    out.push("No strengths were recorded.");
  }
  out.push("");

  if (report.evaluationFound && report.scores.length > 0) {
    out.push("## Rubric scores", "", "| Question | Score | Status |", "| --- | --- | --- |");
    for (const item of report.scores) {
      out.push(`| ${cell(item.label)} | ${item.score} / ${item.max} | ${item.status} |`);
    }
    out.push("");
  }

  if (report.evaluationFound && report.weakAreas.length > 0) {
    out.push("## Areas to work on", "", "Ordered by the marks you can gain back first.", "");
    for (const area of report.weakAreas) {
      out.push(`### ${area.priority}. ${area.label} (${area.score} / ${area.max})`, "");
      if (area.issue) out.push(`**Issue:** ${area.issue}`, "");
      if (area.howToFix.length > 0) {
        out.push("**How to fix:**", "");
        area.howToFix.forEach((step, index) => out.push(`${index + 1}. ${step}`));
        out.push("");
      }
    }
  }

  if (report.recordingChecklist.length > 0) {
    out.push("## Checklist for your next video", "");
    for (const item of report.recordingChecklist) out.push(`- [ ] ${item}`);
    out.push("");
  }

  const plan = timePlanFor(student.project);
  if (plan) {
    out.push("## Suggested time plan", "", "| Time | Segment |", "| --- | --- |");
    for (const row of plan) out.push(`| ${cell(row.time)} | ${cell(row.segment)} |`);
    out.push("");
  }

  return out.join("\n");
}
