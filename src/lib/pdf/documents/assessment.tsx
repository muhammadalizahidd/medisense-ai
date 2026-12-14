import { Text, View } from "@react-pdf/renderer";
import type { AssessDto } from "@/lib/live/assess";
import {
  activeSections,
  answerRows,
  itemRows,
  ratedCopm,
  reportSections,
  sectionName,
  type OtFlow,
} from "@/lib/live/ot-flow";
import { otContext } from "@/lib/live/ot-report";
import { practitioner, type Discipline } from "@/lib/live/catalogue";
import { reportPaper } from "@/lib/live/report-paper";
import type { GoalProgressTable } from "@/lib/live/goal-progress";
import type { ReactNode } from "react";
import {
  ClinicalPaperDocument,
  PAPER_TABLE_WIDTH,
  PaperDocument,
  paperStyles,
} from "./sample-report";
import { pdfColour as c } from "../theme";
import {
  Callout,
  DataTable,
  Doc,
  DocPage,
  MetaGrid,
  Section,
  TitleBlock,
  space,
  type TableColumn,
} from "../components";

const day = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Australia/Brisbane",
  }).format(new Date(iso));

/** "Occupational therapist" for the signature line, from the assessment's discipline. */
const practitionerOf = (d: string) =>
  (practitioner[d as Discipline] ?? "Therapist").replace(
    /^(\w)(.*)$/,
    (_, f: string, r: string) => f + r.toLowerCase(),
  );

const para = { fontSize: 10, lineHeight: 1.55, color: c.ink900, marginBottom: space.sm } as const;

const columns: TableColumn[] = [
  { key: "section", label: "Section", align: "left", flex: 1.4 },
  { key: "finding", label: "Finding", align: "left", flex: 3.4 },
  { key: "ability", label: "Ability", align: "left", flex: 1.3 },
];

/** The words the clinician sees, not the stored performance levels. */
const ability = (p: string) =>
  p === "Partial physical assistance"
    ? "Needs some help"
    : p === "Full assistance / dependent"
      ? "Needs full help"
      : p;

/**
 * An assessment report as a PDF: who and what, the clinician's final narrative, the findings by
 * section, the outcome and the signature. Clinical notes and risks stay out unless the report says
 * them; it is the report the clinician reviewed.
 */
export function AssessmentDocument({
  a,
  progress = null,
}: {
  a: AssessDto;
  /** How each plan goal moved, session by session (OT reports). */
  progress?: GoalProgressTable | null;
}) {
  if (a.ot) return <OtDocument a={a} f={a.ot} progress={progress} />;
  const sections = new Map(a.domains.map((d) => [d.key, d.title]));
  const rows = a.observations
    .filter((o) => o.accepted)
    .map((o) => ({
      section: sections.get(o.domain) ?? o.domain,
      finding: o.notes || o.item,
      ability: ability(o.performance),
    }));
  const unable = a.domains.filter((d) => d.state === "Unable to assess");
  const narrative = (a.report?.text ?? "").split(/\n{2,}/).filter((p) => p.trim());
  const draft = !a.signed;
  return (
    <Doc title={`${a.support} assessment · ${a.participant}`} author={a.clinician}>
      <DocPage
        kind="Assessment report"
        footer={`${a.ref} · Confidential: for the participant and their authorised team only`}
      >
        <TitleBlock
          title={`${a.support} assessment`}
          subtitle={`${a.participant} · ${a.participantId}`}
        />
        {draft && (
          <Callout tone="watch" title="Draft, not signed">
            This report hasn&apos;t been signed yet and may still change.
          </Callout>
        )}
        <MetaGrid
          items={[
            ["Participant", a.participant],
            ["Record number", a.participantId || "—"],
            ["Clinician", a.clinician],
            ["Discipline", a.discipline],
            ["Purpose", a.purpose],
            ["Where", a.mode],
            ["Template", `${a.templateTitle} v${a.templateVersion}`],
            ["Reference", a.ref],
            ["Started", day(a.createdAt)],
            ["Signed", a.signed ? `${a.signed.by}, ${day(a.signed.at)}` : "Not yet"],
          ]}
        />

        <Section title="Report">
          {narrative.length ? (
            narrative.map((p, i) => (
              <Text key={i} style={para}>
                {p.trim()}
              </Text>
            ))
          ) : (
            <Text style={[para, { color: c.ink500 }]}>No report written yet.</Text>
          )}
        </Section>

        {rows.length > 0 && (
          <Section title="Findings by section">
            <DataTable columns={columns} rows={rows} />
          </Section>
        )}

        {unable.length > 0 && (
          <Section title="Not assessed">
            {unable.map((d) => (
              <Text key={d.key} style={para}>
                {d.title}: {d.reason || "Unable to assess"}
              </Text>
            ))}
          </Section>
        )}

        <Section title="Outcome">
          <Text style={[para, { fontWeight: 600 }]}>{a.outcome || "Not chosen yet"}</Text>
          {a.outcomeNote ? <Text style={para}>{a.outcomeNote}</Text> : null}
        </Section>

        <View wrap={false} style={{ marginTop: space.lg }}>
          <Text style={{ fontSize: 9, color: c.ink500, marginBottom: space.xs }}>
            {a.signed ? "Signed" : "To be signed by"}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: 600, color: c.ink900 }}>{a.clinician}</Text>
          <Text style={{ fontSize: 9, color: c.ink700 }}>
            {a.discipline}
            {a.signed ? ` · ${day(a.signed.at)}` : ""}
            {a.coSign.by ? ` · co-signed by ${a.coSign.by}` : ""}
          </Text>
          {a.report?.aiDisclosure ? (
            <Text style={{ fontSize: 8, color: c.ink500, marginTop: space.sm }}>
              AI helped draft this report; the clinician reviewed it and owns the final text.
            </Text>
          ) : null}
        </View>
      </DocPage>
    </Doc>
  );
}

const copmColumns: TableColumn[] = [
  { key: "activity", label: "Activity", align: "left", flex: 2.4, bold: true },
  { key: "area", label: "Area", align: "left", flex: 1.4 },
  { key: "i", label: "Importance", align: "right", flex: 1 },
  { key: "p", label: "Performance", align: "right", flex: 1 },
  { key: "s", label: "Satisfaction", align: "right", flex: 1 },
];
const resultColumns: TableColumn[] = [
  { key: "activity", label: "Area · activity", align: "left", flex: 2, bold: true },
  { key: "help", label: "Help needed", align: "left", flex: 1.3 },
  { key: "measure", label: "Measure", align: "left", flex: 2.4 },
  { key: "how", label: "How we know", align: "left", flex: 1.3 },
];
const answerColumns: TableColumn[] = [
  { key: "q", label: "Question", align: "left", flex: 3 },
  { key: "a", label: "Answer", align: "left", flex: 2.2 },
];

/**
 * The unified OT report in the sample report's paper layout, matching the Report tab: the details
 * table from the record, each included section with its standing paragraph and what the therapist
 * wrote (bold), the COPM and answers tables, then amendments and the signature. Until it is signed,
 * empty sections show their prompts in red. Funding never appears in it.
 */
function OtDocument({
  a,
  f,
  progress,
}: {
  a: AssessDto;
  f: OtFlow;
  progress: GoalProgressTable | null;
}) {
  const ctx = otContext(a);
  const copm = ratedCopm(f);
  const answers = activeSections(f)
    .map((id) => ({ id, rows: answerRows(id, f) }))
    .filter((x) => x.rows.length);
  const list = reportSections(f, ctx);
  const results = itemRows(f);
  const tables: Record<string, ReactNode> = {};
  for (const sec of list) {
    if (sec.table === "copm" && copm.length) {
      tables[sec.key] = (
        <DataTable
          width={PAPER_TABLE_WIDTH}
          columns={copmColumns}
          rows={copm.map((r) => ({
            activity: r.activity,
            area: r.area,
            i: r.importance === null ? "–" : String(r.importance),
            p: r.performance === null ? "–" : String(r.performance),
            s: r.satisfaction === null ? "–" : String(r.satisfaction),
          }))}
        />
      );
    }
    if (sec.table === "answers" && (answers.length || results.length)) {
      const grouped = answers.map((x) => (
        <View key={x.id} style={{ marginBottom: space.md }}>
          <Text style={{ fontSize: 9, fontWeight: 600, color: c.ink700, marginBottom: 4 }}>
            {sectionName(x.id)}
          </Text>
          <DataTable
            width={PAPER_TABLE_WIDTH}
            columns={answerColumns}
            rows={x.rows.map(([q, ans]) => ({ q, a: ans }))}
          />
        </View>
      ));
      tables[sec.key] = (
        <View>
          {results.length > 0 && (
            <View style={{ marginBottom: space.md }}>
              <DataTable
                width={PAPER_TABLE_WIDTH}
                striped={false}
                columns={resultColumns}
                rows={results.map((r) => ({
                  activity: r.activity,
                  help: r.help,
                  measure: r.measure,
                  how: r.how,
                }))}
              />
            </View>
          )}
          {grouped}
        </View>
      );
    }
  }
  const paper = reportPaper(a, list, new Set(Object.keys(tables)));
  const amendments = a.amendments.length > 0 && (
    <View>
      <View />
      <Text style={paperStyles.sectionTitle} minPresenceAhead={60} wrap={false}>
        Amendments
      </Text>
      {a.amendments.map((m, i) => (
        <Text key={i} style={paperStyles.body}>
          {day(m.at)} · {m.by}: {m.reason}. {m.text}
        </Text>
      ))}
    </View>
  );
  if (paper.clinical)
    return (
      <ClinicalPaperDocument
        title={`${a.discipline} assessment · ${a.participant}`}
        author={a.clinician}
        footer={`${a.ref} · Confidential health information`}
        sections={paper.sections}
        clinical={paper.clinical}
        tables={tables}
      >
        {progress && <GoalProgressPdf progress={progress} />}
        {amendments}
      </ClinicalPaperDocument>
    );
  return (
    <PaperDocument
      title={`${a.discipline} assessment · ${a.participant}`}
      author={a.clinician}
      footer={`${a.ref} · Confidential health information`}
      sample={paper.sample}
      values={paper.values}
      prompting={paper.prompting}
      sections={paper.sections}
      tables={tables}
    >
      {progress && <GoalProgressPdf progress={progress} />}
      {amendments}
      <View wrap={false} style={{ marginTop: 28 }}>
        <Text style={{ fontSize: 9, color: c.ink500, marginBottom: 2 }}>
          {a.signed ? "Electronically signed" : "To be signed by"}
        </Text>
        <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 12, color: c.ink900 }}>
          {a.clinician}
        </Text>
        <Text style={{ fontSize: 9, color: c.ink700 }}>
          {practitionerOf(a.discipline)}
          {a.signed ? ` · ${day(a.signed.at)}` : " · Draft, not signed"}
        </Text>
      </View>
    </PaperDocument>
  );
}

/** How each goal moved, session by session, under the report's other sections. */
export function GoalProgressPdf({ progress }: { progress: GoalProgressTable }) {
  return (
    // A short table moves to the next page whole, so its heading is never left behind.
    <View wrap={progress.rows.length > 20}>
      <Text style={paperStyles.sectionTitle} minPresenceAhead={60} wrap={false}>
        Goal Progress
      </Text>
      <Text style={paperStyles.body}>
        How each goal moved, as rated by the treating therapist at the end of each session.
      </Text>
      <DataTable
        width={PAPER_TABLE_WIDTH}
        striped={false}
        columns={[
          { key: "s", label: "Session", align: "left", flex: 1 },
          ...progress.goals.map((g, i) => ({
            key: `g${i}`,
            label: `Goal ${i + 1}: ${g}`,
            align: "left" as const,
            flex: 1.4,
          })),
        ]}
        rows={progress.rows.map((r) => ({
          s: `${r.session} · ${r.date}`,
          ...Object.fromEntries(r.cells.map((c, i) => [`g${i}`, c])),
        }))}
      />
    </View>
  );
}
