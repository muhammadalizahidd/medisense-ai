import { Text, View } from "@react-pdf/renderer";
import {
  comparison,
  spotlight,
  verdicts,
  type Figure,
  type FigureGroup,
} from "@/lib/ops-audit/compare";
import { placeLabel, visitStatusLabel } from "@/lib/ops-audit/daily";
import { type OperationalReport } from "@/lib/ops-audit/operational";
import { pdfColour } from "../theme";
import {
  Block,
  Callout,
  DataTable,
  Doc,
  DocPage,
  EmptyNote,
  LANDSCAPE_TABLE_WIDTH,
  LogoHeader,
  Section,
  TileRows,
  TitleBlock,
  space,
  type TableColumn,
  type Tile,
} from "../components";

const made = (iso: string) =>
  `${new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso))} AEST`;
const dayTime = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
const money = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
});

/** The plain difference beside the before and now columns: "+4", "−12" or "Same". */
const changeText = (now: number, then: number) => {
  const d = now - then;
  return d === 0 ? "Same" : `${d > 0 ? "+" : "−"}${Math.abs(d)}`;
};

const W = LANDSCAPE_TABLE_WIDTH;

const attentionLabel = {
  safety: "Safety",
  "did-not-attend": "Did not attend",
  "late-cancel": "Late cancel",
  "cancelled-not-rebooked": "Not rebooked",
  "no-next-visit": "No next visit",
} as const;

const newStateLabel = {
  "has-therapist": "Has a therapist",
  "needs-therapist": "Needs a therapist",
  "no-service": "No service asked yet",
} as const;

/**
 * The system comparison as a PDF, laid out like the stats audit: numbered sections in the page's
 * order, each with its cards and then every figure before and after. Landscape so every column fits.
 */
export function SystemAuditDocument({
  report: r,
  preparedBy,
}: {
  report: OperationalReport;
  preparedBy: string;
}) {
  const title = `System comparison · ${r.label}`;
  const footer = `${title} · Made ${made(r.generatedAt)} · Confidential`;

  const cmp = comparison(r);
  const by = verdicts(cmp.all);
  const figureCount = cmp.all.length || 1;
  const { top, drop } = spotlight(r.staffChange);
  const showFig = (f: Figure, n: number) => (f.money ? money.format(n) : String(n));
  const figureRows = (list: Figure[]) =>
    list.map((f) => ({
      what: f.label,
      then: showFig(f, f.before),
      now: showFig(f, f.after),
      change: changeText(f.after, f.before),
    }));
  const figureCols: TableColumn[] = [
    { key: "what", label: "What", align: "left", bold: true, flex: 3 },
    { key: "then", label: `Before · ${r.before.label}`, align: "right", flex: 1.6 },
    { key: "now", label: `After · ${r.label}`, align: "right", flex: 1.6 },
    { key: "change", label: "Change", align: "right", flex: 1 },
  ];
  const personLine = (row: (typeof r.staffChange)[number] | undefined) =>
    row
      ? `${row.name} (${row.therapy}): sessions done ${row.beforeDone} to ${row.done}, ${changeText(row.done, row.beforeDone)}.`
      : "No therapist worked in either period.";

  const systemCols: TableColumn[] = [
    { key: "area", label: "Part of the system", align: "left", bold: true, flex: 2 },
    { key: "happened", label: "In this period", align: "left", flex: 4 },
    { key: "waiting", label: "Waiting right now", align: "left", flex: 4 },
  ];
  const sessionCols: TableColumn[] = [
    { key: "when", label: "When", align: "left", flex: 1.6 },
    { key: "ref", label: "Visit", align: "left", keep: true },
    { key: "patient", label: "Patient", align: "left", bold: true, flex: 2 },
    { key: "therapy", label: "Therapy", align: "left", flex: 2 },
    { key: "therapist", label: "Therapist", align: "left", flex: 2 },
    { key: "place", label: "Where", align: "left", flex: 1.3 },
    { key: "purpose", label: "Visit for", align: "left", flex: 1.8 },
    { key: "status", label: "Status", align: "left", flex: 1.2 },
  ];

  const tile = (f: Figure | undefined): Tile[] =>
    f
      ? [
          {
            label: f.label,
            value: showFig(f, f.after),
            note: `Was ${showFig(f, f.before)} · ${changeText(f.after, f.before)}`,
          },
        ]
      : [];
  const pick = (groups: FigureGroup[], key: string) =>
    groups.flatMap((g) => g.items).find((f) => f.key === key);
  const groupTables = (groups: FigureGroup[], first: string) =>
    groups.map((g, i) => (
      <Block key={g.title ?? i} rows={g.items.length}>
        {g.items.length ? (
          <DataTable
            columns={[
              { ...figureCols[0], label: g.title ?? first } as TableColumn,
              ...figureCols.slice(1),
            ]}
            rows={figureRows(g.items)}
            striped={false}
            width={W}
          />
        ) : (
          <EmptyNote>{`${g.title ?? first}: nothing recorded.`}</EmptyNote>
        )}
      </Block>
    ));
  const leader = (
    name: string | undefined,
    detail: string,
    count: number | undefined,
    unit: string,
  ) => (name && count ? `${name} · ${detail}${count} ${unit}${count === 1 ? "" : "s"}` : "—");
  const topBy = <T,>(rows: T[], key: (x: T) => number) =>
    [...rows].sort((a, b) => key(b) - key(a))[0];
  const tNow = topBy(r.staffChange, (x) => x.done);
  const tThen = topBy(r.staffChange, (x) => x.beforeDone);
  const thNow = topBy(r.therapies, (x) => x.visits);
  const thThen = topBy(r.therapies, (x) => x.before);

  return (
    <Doc title={title} author={preparedBy}>
      <DocPage kind="System comparison" footer={footer} orientation="landscape" band={false}>
        <LogoHeader orientation="landscape" />
        <TitleBlock
          title={title}
          subtitle={`${r.days === 1 ? "One day" : `${r.days} days`} against ${r.before.label} (${r.before.days === 1 ? "one day" : `${r.before.days} days`}) · Brisbane time`}
        />
        <DataTable
          columns={[
            { key: "period", label: "After · new", align: "left", flex: 2 },
            { key: "compared", label: "Before · earlier", align: "left", flex: 2 },
            { key: "made", label: "Made", align: "left", flex: 2 },
            { key: "by", label: "Made by", align: "left", flex: 2 },
          ]}
          rows={[
            {
              period: r.label,
              compared: r.before.label,
              made: made(r.generatedAt),
              by: preparedBy,
            },
          ]}
          striped={false}
          width={W}
        />

        <Section title="Overall summary">
          <TileRows
            tiles={[
              {
                label: "Got better",
                value: String(by.good.length),
                note: `${by.good.length} of ${cmp.all.length} figures`,
              },
              {
                label: "Got worse",
                value: String(by.bad.length),
                note: `${by.bad.length} of ${cmp.all.length} figures`,
              },
              {
                label: "Stayed the same",
                value: String(by.same.length),
                note: `${by.same.length} of ${cmp.all.length} figures`,
              },
              {
                label: "Figures compared",
                value: String(cmp.all.length),
                note: `${r.label} against ${r.before.label}`,
              },
            ]}
          />
          <View
            style={{
              flexDirection: "row",
              height: 8,
              width: W,
              marginTop: space.md,
              borderRadius: 4,
              overflow: "hidden",
              backgroundColor: pdfColour.border,
            }}
          >
            <View
              style={{
                width: (W * by.good.length) / figureCount,
                backgroundColor: pdfColour.healthy,
              }}
            />
            <View
              style={{ width: (W * by.bad.length) / figureCount, backgroundColor: pdfColour.over }}
            />
          </View>
          <View style={{ marginTop: space.md }} wrap={false}>
            <Callout title="Did the most work">{personLine(top)}</Callout>
            <View style={{ marginTop: space.sm }}>
              <Callout
                tone={drop && drop.done < drop.beforeDone ? "alert" : "watch"}
                title={
                  drop && drop.done < drop.beforeDone ? "Went down the most" : "Least progress"
                }
              >
                {personLine(drop)}
              </Callout>
            </View>
          </View>
        </Section>

        <Section title="01 · Visits">
          <TileRows
            tiles={[
              ...tile(pick(cmp.visits, "visits")),
              ...tile(pick(cmp.visits, "cancelled")),
              ...tile(pick(cmp.visits, "didNotAttend")),
              {
                label: "Still booked",
                value: String(r.now.booked),
                note: `Was ${r.then.booked} · ${changeText(r.now.booked, r.then.booked)}`,
              },
            ]}
          />
          {groupTables(cmp.visits, "Visits")}
        </Section>

        <Section title="02 · Patients">
          <TileRows
            tiles={cmp.patients
              .flatMap((g) => g.items)
              .slice(0, 8)
              .flatMap(tile)}
          />
          {groupTables(cmp.patients, "Patients")}
          <Block rows={r.newPatients.length}>
            {r.newPatients.length ? (
              <DataTable
                columns={[
                  { key: "name", label: "New patient · after", align: "left", bold: true, flex: 2 },
                  { key: "joined", label: "Joined", align: "left", flex: 1.6 },
                  { key: "therapies", label: "Therapies asked for", align: "left", flex: 3 },
                  { key: "state", label: "Therapist", align: "left", flex: 1.8 },
                ]}
                rows={r.newPatients.map((p) => ({
                  name: p.name,
                  joined: dayTime(p.joined),
                  therapies: p.therapies.join(", ") || "—",
                  state: newStateLabel[p.state],
                }))}
                striped={false}
                width={W}
              />
            ) : (
              <EmptyNote>No new patients joined in the new period.</EmptyNote>
            )}
          </Block>
          {r.waiting.length > 0 && (
            <Block rows={r.waiting.length}>
              <DataTable
                columns={[
                  { key: "name", label: "Needs a therapist", align: "left", bold: true, flex: 2 },
                  { key: "therapy", label: "Therapy needed", align: "left", flex: 2 },
                  { key: "place", label: "Where", align: "left", flex: 1.4 },
                  { key: "days", label: "Days waiting", align: "right" },
                ]}
                rows={r.waiting.map((w) => ({
                  name: w.name,
                  therapy: w.therapy,
                  place: placeLabel[w.place],
                  days: String(w.days),
                }))}
                striped={false}
                width={W}
              />
            </Block>
          )}
          {r.attention.length > 0 && (
            <Block rows={r.attention.length}>
              <DataTable
                columns={[
                  { key: "kind", label: "Needs attention", align: "left", bold: true, flex: 1.6 },
                  { key: "name", label: "Patient", align: "left", flex: 2 },
                  { key: "reason", label: "What happened", align: "left", flex: 4 },
                  { key: "at", label: "When", align: "left", flex: 1.6 },
                ]}
                rows={r.attention.map((a) => ({
                  kind: attentionLabel[a.kind],
                  name: a.name,
                  reason: a.reason,
                  at: a.at ? dayTime(a.at) : "—",
                }))}
                striped={false}
                width={W}
              />
            </Block>
          )}
        </Section>

        <Section title="03 · Sessions and notes">
          <TileRows tiles={(cmp.sessions[0]?.items ?? []).flatMap(tile)} />
          {groupTables(cmp.sessions, "Sessions")}
          {r.staffChange.length > 0 && (
            <Block rows={r.staffChange.length}>
              <DataTable
                columns={[
                  { key: "name", label: "Therapist", align: "left", bold: true, flex: 2.2 },
                  { key: "therapy", label: "Therapy type", align: "left", flex: 2.2 },
                  { key: "then", label: `Sessions done · before`, align: "right", flex: 1.4 },
                  { key: "now", label: `Sessions done · after`, align: "right", flex: 1.4 },
                  { key: "change", label: "Change", align: "right" },
                ]}
                rows={r.staffChange.map((t) => ({
                  name: t.name,
                  therapy: t.therapy,
                  then: String(t.beforeDone),
                  now: String(t.done),
                  change: changeText(t.done, t.beforeDone),
                }))}
                striped={false}
                width={W}
              />
            </Block>
          )}
        </Section>

        <Section title="04 · Assessments and plans">
          <TileRows tiles={cmp.assessments.flatMap((g) => g.items).flatMap(tile)} />
          {groupTables(cmp.assessments, "Assessments and plans")}
        </Section>

        <Section title="05 · Top therapist, top therapy and most questions">
          <Block rows={3}>
            <DataTable
              columns={[
                { key: "what", label: "Who led", align: "left", bold: true, flex: 1.6 },
                { key: "then", label: `Before · ${r.before.label}`, align: "left", flex: 3 },
                { key: "now", label: `After · ${r.label}`, align: "left", flex: 3 },
              ]}
              rows={[
                {
                  what: "Top therapist",
                  then: leader(
                    tThen?.name,
                    `${tThen?.therapy ?? ""} · `,
                    tThen?.beforeDone,
                    "session",
                  ),
                  now: leader(tNow?.name, `${tNow?.therapy ?? ""} · `, tNow?.done, "session"),
                },
                {
                  what: "Top therapy",
                  then: leader(thThen?.therapy, "", thThen?.before, "visit"),
                  now: leader(thNow?.therapy, "", thNow?.visits, "visit"),
                },
                {
                  what: "Most questions",
                  then: leader(r.queries.then?.name, "", r.queries.then?.count, "message"),
                  now: leader(r.queries.now?.name, "", r.queries.now?.count, "message"),
                },
              ]}
              striped={false}
              width={W}
            />
          </Block>
        </Section>

        <Section title="06 · The rest of the system">
          {groupTables(cmp.rest, "The rest of the system")}
          <Block rows={r.system.length}>
            <DataTable
              columns={systemCols}
              rows={r.system.map((m) => ({
                area: m.name,
                happened: m.metrics
                  .map(
                    (x) =>
                      `${x.label}: ${x.money ? money.format(x.now) : x.now} (was ${x.money ? money.format(x.then) : x.then})`,
                  )
                  .join(" · "),
                waiting: m.open.length
                  ? m.open.map((o) => `${o.label}: ${o.count}`).join(" · ")
                  : "—",
              }))}
              striped={false}
              width={W}
            />
          </Block>
        </Section>

        <Section title={`07 · What got better (${by.good.length}) and worse (${by.bad.length})`}>
          <Block rows={by.good.length} breakable>
            {by.good.length ? (
              <DataTable
                columns={[
                  { ...figureCols[0], label: "Got better" } as TableColumn,
                  ...figureCols.slice(1),
                ]}
                rows={figureRows(by.good)}
                striped={false}
                width={W}
              />
            ) : (
              <EmptyNote>Nothing got better.</EmptyNote>
            )}
          </Block>
          <Block rows={by.bad.length}>
            {by.bad.length ? (
              <DataTable
                columns={[
                  { ...figureCols[0], label: "Got worse" } as TableColumn,
                  ...figureCols.slice(1),
                ]}
                rows={figureRows(by.bad)}
                striped={false}
                width={W}
              />
            ) : (
              <EmptyNote>Nothing got worse.</EmptyNote>
            )}
          </Block>
        </Section>

        <Section title={`Every session in the new period (${r.visits.length})`}>
          {r.visits.length ? (
            <DataTable
              columns={sessionCols}
              rows={r.visits.map((v) => ({
                when: dayTime(v.start),
                ref: v.ref || "—",
                patient: v.patient,
                therapy: v.therapy,
                therapist: v.therapist,
                place: placeLabel[v.place],
                purpose: v.purpose === "Not given" ? "Not given on the booking" : v.purpose,
                status: visitStatusLabel[v.status],
              }))}
              striped={false}
              width={W}
            />
          ) : (
            <EmptyNote>No visits in this period.</EmptyNote>
          )}
        </Section>

        <Text
          style={{ marginTop: space.lg, fontSize: 7, color: pdfColour.ink500, lineHeight: 1.4 }}
        >
          {
            "Figures are counted from the live records when this file was made. A later change to a record shows the next time the report is made."
          }
        </Text>
      </DocPage>
    </Doc>
  );
}
