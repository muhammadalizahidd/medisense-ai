import { Text, View } from "@react-pdf/renderer";
import type { AssessDto } from "@/lib/live/assess";
import {
  activeSections,
  answerRows,
  printedSections,
  ratedCopm,
  sectionName,
  type OtFlow,
} from "@/lib/live/ot-flow";
import { otContext } from "@/lib/live/ot-report";
import { pdfColour as c } from "../theme";
import {
  BulletList,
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
export function AssessmentDocument({ a }: { a: AssessDto }) {
  if (a.ot) return <OtDocument a={a} f={a.ot} />;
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

/** Paragraphs and bullet lists from a section's text ("• " starts a bullet). */
function Body({ text }: { text: string }) {
  const out: ({ bullets: string[] } | { para: string })[] = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("• ")) {
      const last = out.at(-1);
      if (last && "bullets" in last) last.bullets.push(line.slice(2));
      else out.push({ bullets: [line.slice(2)] });
    } else if (line.trim()) out.push({ para: line.trim() });
  }
  return (
    <>
      {out.map((b, i) =>
        "bullets" in b ? (
          <BulletList key={i} items={b.bullets} />
        ) : (
          <Text key={i} style={para}>
            {b.para}
          </Text>
        ),
      )}
    </>
  );
}

const copmColumns: TableColumn[] = [
  { key: "activity", label: "Activity", align: "left", flex: 2.4, bold: true },
  { key: "area", label: "Area", align: "left", flex: 1.4 },
  { key: "i", label: "Importance", align: "right", flex: 1 },
  { key: "p", label: "Performance", align: "right", flex: 1 },
  { key: "s", label: "Satisfaction", align: "right", flex: 1 },
];
const answerColumns: TableColumn[] = [
  { key: "q", label: "Question", align: "left", flex: 3 },
  { key: "a", label: "Answer", align: "left", flex: 2.2 },
];

/**
 * The unified OT report: the sections the therapist edited, in order and numbered, with the COPM
 * and answers tables, amendments and the signature. Funding never appears in it.
 */
function OtDocument({ a, f }: { a: AssessDto; f: OtFlow }) {
  const ctx = otContext(a);
  const copm = ratedCopm(f);
  const answers = activeSections(f)
    .map((id) => ({ id, rows: answerRows(id, f) }))
    .filter((x) => x.rows.length);
  const list = printedSections(f, ctx, { copm: copm.length > 0, answers: answers.length > 0 });
  const draft = !a.signed;
  return (
    <Doc title={`Occupational therapy assessment · ${a.participant}`} author={a.clinician}>
      <DocPage
        kind="Assessment report"
        footer={`${a.ref} · Confidential health information: for the patient and their authorised team only`}
      >
        <TitleBlock
          title="Occupational Therapy Assessment Report"
          subtitle={`${a.purpose} assessment · ${f.visitType || a.mode} · ${draft ? "Draft" : "Final"}`}
        />
        {draft && (
          <Callout tone="watch" title="Draft, not signed">
            This report hasn&apos;t been signed yet and may still change.
          </Callout>
        )}
        <MetaGrid
          items={[
            ["Patient", a.participant],
            ["Record number", a.participantId || "—"],
            [
              "Date of birth",
              a.profile.dateOfBirth
                ? `${day(a.profile.dateOfBirth)}${a.profile.age !== null ? ` (${a.profile.age})` : ""}`
                : "—",
            ],
            ["Suburb", a.profile.suburb || "—"],
            ["Therapist", `${a.clinician}, ${a.discipline}`],
            ["Reference", a.ref],
            ["Started", day(a.createdAt)],
            ["Signed", a.signed ? `${a.signed.by}, ${day(a.signed.at)}` : "Not yet"],
          ]}
        />
        {list.map((sec, i) => (
          <Section key={sec.key} title={`${i + 1}. ${sec.heading}`}>
            {sec.body.trim() ? (
              <Body text={sec.body} />
            ) : sec.must ? (
              <Text style={[para, { color: c.ink500 }]}>Not yet written.</Text>
            ) : null}
            {sec.table === "copm" && copm.length > 0 && (
              <DataTable
                columns={copmColumns}
                rows={copm.map((r) => ({
                  activity: r.activity,
                  area: r.area,
                  i: r.importance === null ? "–" : String(r.importance),
                  p: r.performance === null ? "–" : String(r.performance),
                  s: r.satisfaction === null ? "–" : String(r.satisfaction),
                }))}
              />
            )}
            {sec.table === "answers" &&
              answers.map((x) => (
                <View key={x.id} style={{ marginBottom: space.md }}>
                  <Text style={{ fontSize: 9, fontWeight: 600, color: c.ink700, marginBottom: 4 }}>
                    {sectionName(x.id)}
                  </Text>
                  <DataTable
                    columns={answerColumns}
                    rows={x.rows.map(([q, ans]) => ({ q, a: ans }))}
                  />
                </View>
              ))}
          </Section>
        ))}
        {a.amendments.length > 0 && (
          <Section title={`${list.length + 1}. Amendments`}>
            {a.amendments.map((m, i) => (
              <Text key={i} style={para}>
                {day(m.at)} · {m.by}: {m.reason}. {m.text}
              </Text>
            ))}
          </Section>
        )}
        <View wrap={false} style={{ marginTop: space.lg }}>
          <Text style={{ fontSize: 9, color: c.ink500, marginBottom: space.xs }}>
            {a.signed ? "Electronically signed" : "To be signed by"}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: 600, color: c.ink900 }}>{a.clinician}</Text>
          <Text style={{ fontSize: 9, color: c.ink700 }}>
            Occupational therapist{a.signed ? ` · ${day(a.signed.at)}` : ""}
          </Text>
        </View>
      </DocPage>
    </Doc>
  );
}
