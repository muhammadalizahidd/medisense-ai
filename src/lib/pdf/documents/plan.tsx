import { Text, View } from "@react-pdf/renderer";
import { gasLevels, intervalText } from "@/lib/live/ot-flow";
import { planPaper } from "@/lib/live/plan-paper";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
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
  iso
    ? new Intl.DateTimeFormat("en-AU", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Australia/Brisbane",
      }).format(new Date(iso))
    : "Not set";

const para = { fontSize: 10, lineHeight: 1.55, color: c.ink900, marginBottom: space.sm } as const;

const goalColumns: TableColumn[] = [
  { key: "k", label: "", align: "left", flex: 1.2, bold: true },
  { key: "v", label: "", align: "left", flex: 4 },
];
const actionColumns: TableColumn[] = [
  { key: "t", label: "Action", align: "left", flex: 4 },
  { key: "o", label: "Who", align: "left", flex: 1.6 },
];
const sessionColumns: TableColumn[] = [
  { key: "d", label: "Session", align: "left", flex: 1.6, keep: true },
  { key: "a", label: "Attendance", align: "left", flex: 1.3 },
  { key: "g", label: "Goal ratings", align: "left", flex: 3 },
];

/**
 * A treatment plan as a PDF: plan details with the sessions the therapist set, each goal with its
 * baseline, target, goal attainment levels and interventions, actions, home program, precautions
 * and the signature. No funding appears in it.
 */
export function PlanDocument({ p, sessions }: { p: PlanFullDto; sessions: PlanSessionRow[] }) {
  const live = p.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));
  const draft = !p.signed;
  const title = (id: string) => p.goals.find((g) => g.id === id)?.title ?? "Goal";
  let n = 0;
  return (
    <Doc title={`Treatment plan · ${p.participant}`} author={p.clinician}>
      <DocPage
        kind="Treatment plan"
        footer={`${p.ref} v${p.version} · Confidential health information: for the patient and their authorised team only`}
      >
        <TitleBlock
          title="Treatment Plan"
          subtitle={`${p.participant} · ${p.support} · version ${p.version} · ${draft ? "Draft" : p.state}`}
        />
        {draft && (
          <Callout tone="watch" title="Draft, not signed">
            This plan hasn&apos;t been agreed and signed yet and may still change.
          </Callout>
        )}
        <MetaGrid
          items={[
            ["Patient", p.participant],
            ["Record number", p.participantId || "—"],
            ["Therapist", `${p.clinician}, ${p.discipline}`],
            ["Reference", `${p.ref} v${p.version}`],
            ["Start", day(p.startDate)],
            ["Review", day(p.reviewDate)],
            [
              "Sessions",
              p.ot.sessions
                ? `${p.ot.sessions}${p.ot.interval ? `, ${intervalText(p.ot.interval, p.ot.days).toLowerCase()}` : ""}`
                : "Not set",
            ],
            ["Session length", p.ot.minutes ? `${p.ot.minutes} minutes` : "Not set"],
            ["Setting", p.setting || "Not set"],
            ["Delivered by", p.ot.deliveredBy.join(", ") || "Not set"],
          ]}
        />
        {p.rationale.trim() ? (
          <Section title={`${++n}. Why this plan`}>
            <Text style={para}>{p.rationale.trim()}</Text>
          </Section>
        ) : null}
        {live.map((g, i) => {
          const ivs = p.interventions.filter((x) => x.goalIds.includes(g.id)).map((x) => x.name);
          return (
            <Section key={g.id} title={`${++n}. Goal ${i + 1}: ${g.title}`}>
              {g.description ? <Text style={para}>{g.description}</Text> : null}
              <DataTable
                columns={goalColumns}
                rows={[
                  {
                    k: "Baseline",
                    v: g.baseline ? `${g.baseline}${g.unit ? ` ${g.unit}` : ""}` : "–",
                  },
                  {
                    k: "Target",
                    v: `${g.target ? `${g.target}${g.unit ? ` ${g.unit}` : ""}` : "–"}${g.timeframe ? ` within ${g.timeframe}` : ""}`,
                  },
                  ...gasLevels
                    .filter((v) => g.gas[String(v) as keyof typeof g.gas])
                    .map((v) => ({
                      k: `GAS ${v > 0 ? "+" : ""}${v}`,
                      v: g.gas[String(v) as keyof typeof g.gas],
                    })),
                  { k: "Interventions", v: ivs.join("; ") || "To be decided" },
                ]}
              />
            </Section>
          );
        })}
        {p.ot.actions.length > 0 && (
          <Section title={`${++n}. Actions`}>
            <DataTable
              columns={actionColumns}
              rows={p.ot.actions.map((x) => ({ t: x.text, o: x.owner || "Not assigned" }))}
            />
          </Section>
        )}
        {p.ot.homeProgram.length > 0 && (
          <Section title={`${++n}. Home program`}>
            <BulletList items={p.ot.homeProgram} />
          </Section>
        )}
        {p.ot.notes.trim() ? (
          <Section title={`${++n}. Notes`}>
            <Text style={para}>{p.ot.notes.trim()}</Text>
          </Section>
        ) : null}
        {sessions.length > 0 && (
          <Section title={`${++n}. Sessions`}>
            <DataTable
              columns={sessionColumns}
              rows={sessions.map((s) => ({
                d: day(s.start),
                a: s.attendance,
                g:
                  Object.entries(s.gas)
                    .map(([id, v]) => `${title(id)} ${v > 0 ? "+" : ""}${v}`)
                    .join("; ") || "–",
              }))}
            />
          </Section>
        )}
        <Section title={`${++n}. Precautions`}>
          <Text style={para}>{p.precautions.trim() || "None recorded."}</Text>
        </Section>
        <Section title={`${++n}. Agreement`}>
          <Text style={para}>
            {p.informed === "Agreed"
              ? `${p.participant.split(" ")[0]} agreed to this plan and its goals were set with them.`
              : "Patient agreement not yet recorded."}
          </Text>
        </Section>
        <View wrap={false} style={{ marginTop: space.lg }}>
          <Text style={{ fontSize: 9, color: c.ink500, marginBottom: space.xs }}>
            {p.signed ? "Electronically signed" : "To be signed by"}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: 600, color: c.ink900 }}>{p.clinician}</Text>
          <Text style={{ fontSize: 9, color: c.ink700 }}>
            {p.discipline}
            {p.signed ? ` · ${day(p.signed.at)}` : ""}
          </Text>
        </View>
      </DocPage>
    </Doc>
  );
}

/** The plan as the plan tab draws it, from the same `planPaper`, so the two always match. */
export function PlanPaperDocument({ p }: { p: PlanFullDto }) {
  const paper = planPaper(p);
  const { signature } = paper;
  const signed = Boolean(p.signed);
  const heading = {
    fontSize: 9,
    fontWeight: 700,
    color: c.accent,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    paddingBottom: 3,
    borderBottomWidth: 0.7,
    borderBottomColor: c.border,
    marginBottom: 6,
  } as const;
  return (
    <Doc title={`Treatment plan · ${p.participant}`} author={p.clinician}>
      <DocPage
        kind="Treatment plan"
        footer={`${p.ref} v${p.version} · Confidential health information`}
      >
        <TitleBlock title={paper.title} subtitle={`${paper.reference} · ${paper.date}`} />
        {paper.sections.map((section) => (
          <View key={section.heading} style={{ marginBottom: space.md }}>
            <Text style={heading} minPresenceAhead={40}>
              {section.heading}
            </Text>
            {section.block?.kind === "text" && <Text style={para}>{section.block.text}</Text>}
            {section.block?.kind === "facts" && (
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                {section.block.facts.map(([label, value]) => (
                  <View key={label} style={{ width: "50%", flexDirection: "row", marginBottom: 3 }}>
                    <Text style={{ width: 70, fontSize: 9, color: c.ink500 }}>{label}</Text>
                    <Text style={{ flex: 1, fontSize: 9, fontWeight: 600, color: c.ink900 }}>
                      {value.replaceAll("→", "–")}
                    </Text>
                  </View>
                ))}
              </View>
            )}
            {section.block?.kind === "table" && (
              <DataTable
                striped={false}
                columns={section.block.columns.map((col, i) => ({
                  key: `c${i}`,
                  label: col.label,
                  flex: col.flex,
                  align: "left" as const,
                  bold: section.block?.kind === "table" && section.block.strong === i,
                }))}
                rows={section.block.rows.map((row) =>
                  Object.fromEntries(row.map((value, i) => [`c${i}`, value])),
                )}
              />
            )}
            {!section.block && (
              <Text style={[para, { color: c.over }]}>Still to write: {section.missing}.</Text>
            )}
          </View>
        ))}
        <View wrap={false} style={{ marginTop: space.lg }}>
          {signed && (
            <Text style={{ fontSize: 16, color: c.ink900, marginBottom: 4 }}>{signature.name}</Text>
          )}
          <Text style={{ fontSize: 10, color: c.ink900 }}>
            {signature.name} · {signature.role}
          </Text>
          <Text style={{ fontSize: 8.5, color: c.ink500, marginTop: 2 }}>{signature.line}</Text>
          {signature.sentTo && (
            <Text style={{ fontSize: 8.5, color: c.ink500, marginTop: 2 }}>
              Sent to: {signature.sentTo}
            </Text>
          )}
        </View>
      </DocPage>
    </Doc>
  );
}
