/**
 * Suggested time plans for each video, keyed by the project name in the report. The plan is the same
 * for every student on that project, so it lives in code. A project without a plan shows no time plan.
 * Keys are lowercase, matched after trimming the project name.
 */
export type TimePlanRow = { time: string; segment: string };

const INTELLIGENT_RAG_CHALLENGE: TimePlanRow[] = [
  { time: "0:00–0:40", segment: "Problem, users and visible score" },
  { time: "0:40–2:00", segment: "Pipeline walkthrough with real values" },
  { time: "2:00–3:00", segment: "Chunking choice and reason" },
  { time: "3:00–4:00", segment: "Retrieval settings and what you tried" },
  { time: "4:00–6:00", segment: "Live demo: cited answer, then refused question" },
  { time: "6:00–6:40", segment: "How the guardrail works and proof of it" },
  { time: "6:40–7:30", segment: "Reflection: one failing case, its cause and a fix" },
];

const PLANS: Record<string, TimePlanRow[]> = {
  "intelligent rag challenge": INTELLIGENT_RAG_CHALLENGE,
};

/** The time plan for a project, or null when the project has none. */
export function timePlanFor(project: string): TimePlanRow[] | null {
  return PLANS[project.trim().toLowerCase()] ?? null;
}
