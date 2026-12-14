import type { AssessDto } from "@/lib/live/assess";
import type { GoalProgressTable } from "@/lib/live/goal-progress";
import type { OtFlow } from "@/lib/live/ot-flow";
import { resultHeads, reviewName, reviewPaper } from "@/lib/live/review-paper";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import { DataTable } from "../components";
import { GoalProgressPdf } from "./assessment";
import { ClinicalPaperDocument, PAPER_TABLE_WIDTH } from "./sample-report";

/**
 * The progress or discharge report, drawn from the same `reviewPaper` as the Review & reports tab,
 * so the page and the PDF always match.
 */
export function ReviewDocument({
  a,
  p,
  sessions,
  review,
  progress,
}: {
  a: AssessDto;
  p: PlanFullDto;
  sessions: PlanSessionRow[];
  review: OtFlow["review"];
  progress: GoalProgressTable | null;
}) {
  const paper = reviewPaper(a, p, sessions, review);
  const goals = paper.results.length ? (
    <DataTable
      width={PAPER_TABLE_WIDTH}
      striped={false}
      columns={resultHeads.map((label, i) => ({
        key: `c${i}`,
        label,
        align: "left" as const,
        flex: i ? 1 : 2,
        bold: !i,
      }))}
      rows={paper.results.map((r) => Object.fromEntries(r.map((x, i) => [`c${i}`, x])))}
    />
  ) : null;
  return (
    <ClinicalPaperDocument
      title={`${reviewName(review)} · ${p.participant}`}
      author={p.clinician}
      footer={`${p.ref} · Confidential health information`}
      clinical={paper.clinical}
      sections={paper.sections}
      tables={goals ? { goals } : {}}
      appendix={progress && <GoalProgressPdf progress={progress} />}
    />
  );
}
