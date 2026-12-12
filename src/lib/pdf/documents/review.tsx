import { Text, View } from "@react-pdf/renderer";
import type { AssessDto } from "@/lib/live/assess";
import type { GoalProgressTable } from "@/lib/live/goal-progress";
import type { OtFlow } from "@/lib/live/ot-flow";
import { resultHeads, reviewName, reviewPaper } from "@/lib/live/review-paper";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import { DataTable } from "../components";
import { pdfColour as c } from "../theme";
import { GoalProgressPdf } from "./assessment";
import { PaperDocument, paperStyles } from "./sample-report";

const day = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Australia/Brisbane",
  }).format(new Date(iso));

/**
 * The progress review or discharge report in the other reports' paper layout, drawn from the same
 * `reviewPaper` as the Review & reports tab, so the page and the PDF always match.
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
    <PaperDocument
      title={`${reviewName(review)} · ${p.participant}`}
      author={p.clinician}
      footer={`${p.ref} v${p.version} · Confidential health information`}
      sample={paper.sample}
      values={paper.values}
      prompting={paper.prompting}
      sections={paper.sections}
      tables={goals ? { goals } : {}}
    >
      {progress && <GoalProgressPdf progress={progress} />}
      <View wrap={false} style={{ marginTop: 28 }}>
        <Text style={{ fontSize: 9, color: c.ink500, marginBottom: 2 }}>
          {review.signed ? "Signed by" : "Not signed yet"}
        </Text>
        {review.signed && (
          <Text style={paperStyles.body}>
            {review.signed.by} · {p.discipline} · {day(review.signed.at)}
          </Text>
        )}
      </View>
    </PaperDocument>
  );
}
