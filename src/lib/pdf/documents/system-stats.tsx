import { Text } from "@react-pdf/renderer";
import { placeLabel, visitStatusLabel } from "@/lib/ops-audit/daily";
import { type OperationalReport, type OpsModule } from "@/lib/ops-audit/operational";
import { pdfColour } from "../theme";
import {
  DataTable,
  Doc,
  DocPage,
  EmptyNote,
  LANDSCAPE_TABLE_WIDTH,
  LogoHeader,
  Section,
  Block,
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

const W = LANDSCAPE_TABLE_WIDTH;

const LEVEL = { alert: "Needs action", watch: "Keep an eye on", calm: "Fine for now" } as const;
const RANK = { alert: 0, watch: 1, calm: 2 } as const;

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

const waitingCols: TableColumn[] = [
  { key: "what", label: "Waiting right now", align: "left", bold: true, flex: 4 },
  { key: "part", label: "Part of the system", align: "left", flex: 2.4 },
  { key: "level", label: "How urgent", align: "left", flex: 1.6 },
  { key: "count", label: "How many", align: "right", flex: 1 },
];
const waitingRows = (mods: OpsModule[]) =>
  mods
    .flatMap((m) => m.open.map((o) => ({ ...o, part: m.name })))
    .sort((a, b) => RANK[a.level] - RANK[b.level] || b.count - a.count)
    .map((o) => ({
      what: o.label,
      part: o.part,
      level: o.count > 0 ? LEVEL[o.level] : "Nothing waiting",
      count: String(o.count),
    }));

function WaitingTable({ mods }: { mods: OpsModule[] }) {
  const rows = waitingRows(mods);
  if (!rows.length) return null;
  return (
    <Block rows={rows.length}>
      <DataTable columns={waitingCols} rows={rows} striped={false} width={W} />
    </Block>
  );
}

/**
 * The system stats audit as a PDF: every figure for the chosen days, section by section in the same
 * order as the page, with what is waiting right now. One period only, no comparison.
 */
export function SystemStatsDocument({
  report: r,
  preparedBy,
}: {
  report: OperationalReport;
  preparedBy: string;
}) {
  const title = `System stats audit · ${r.label}`;
  const footer = `${title} · Made ${made(r.generatedAt)} · Confidential`;
  const n = r.now;
  const mod = (id: OpsModule["id"]) => r.system.find((m) => m.id === id);
  const mods = (ids: OpsModule["id"][]) => ids.map(mod).filter((m): m is OpsModule => Boolean(m));
  const metric = (id: OpsModule["id"], label: string) =>
    mod(id)?.metrics.find((x) => x.label === label)?.now ?? 0;
  const moduleTiles = (id: OpsModule["id"], rename: Record<string, string> = {}): Tile[] =>
    (mod(id)?.metrics ?? []).map((x) => ({
      label: rename[x.label] ?? x.label,
      value: x.money ? money.format(x.now) : String(x.now),
      note: mod(id)?.name,
    }));
  const unsigned = r.visits.filter((v) => v.note === "not-signed" || v.note === "none").length;
  const alerts = r.system.flatMap((m) => m.open).filter((o) => o.level === "alert" && o.count > 0);
  const watch = r.system.flatMap((m) => m.open).filter((o) => o.level === "watch" && o.count > 0);
  const wherePlaces = (places: Partial<Record<string, number>>) =>
    Object.entries(places)
      .filter(([, c]) => c)
      .map(([p, c]) => `${p} ${c}`)
      .join(" · ");

  return (
    <Doc title={title} author={preparedBy}>
      <DocPage kind="System stats audit" footer={footer} orientation="landscape" band={false}>
        <LogoHeader orientation="landscape" />
        <TitleBlock
          title={title}
          subtitle={`${r.days === 1 ? "One day" : `${r.days} days`} · every figure in Medisense, section by section · Brisbane time`}
        />
        <DataTable
          columns={[
            { key: "period", label: "Period", align: "left", flex: 2 },
            { key: "days", label: "Days", align: "left", flex: 1 },
            { key: "made", label: "Made", align: "left", flex: 2 },
            { key: "by", label: "Made by", align: "left", flex: 2 },
          ]}
          rows={[
            { period: r.label, days: String(r.days), made: made(r.generatedAt), by: preparedBy },
          ]}
          striped={false}
          width={W}
        />

        <Section title="01 · Visits">
          <TileRows
            tiles={[
              { label: "Visits planned", value: String(n.visits), note: "Booked for these days" },
              { label: "Sessions done", value: String(n.done), note: "Finished visits" },
              { label: "Still booked", value: String(n.booked), note: "Not happened yet" },
              { label: "Cancelled", value: String(n.cancelled), note: "By patient or clinic" },
              {
                label: "Did not attend",
                value: String(n.didNotAttend),
                note: "Patient did not come",
              },
              { label: "Home visits", value: String(n.home) },
              { label: "School visits", value: String(n.school) },
              { label: "Telehealth", value: String(n.telehealth) },
            ]}
          />
          <Block rows={r.places.length}>
            {r.places.length ? (
              <DataTable
                columns={[
                  { key: "place", label: "Where", align: "left", bold: true, flex: 1.6 },
                  { key: "visits", label: "Visits", align: "right" },
                  { key: "done", label: "Done", align: "right" },
                  { key: "therapies", label: "Therapies", align: "left", flex: 5 },
                ]}
                rows={r.places.map((p) => ({
                  place: placeLabel[p.place],
                  visits: String(p.visits),
                  done: String(p.done),
                  therapies: p.therapies.map((t) => `${t.therapy} ${t.count}`).join(" · ") || "—",
                }))}
                striped={false}
                width={W}
              />
            ) : (
              <EmptyNote>No visits in this period.</EmptyNote>
            )}
          </Block>
          {r.purposes.length > 0 && (
            <Block rows={r.purposes.length}>
              <DataTable
                columns={[
                  {
                    key: "purpose",
                    label: "What the visit was for",
                    align: "left",
                    bold: true,
                    flex: 3,
                  },
                  { key: "visits", label: "Visits", align: "right" },
                  { key: "done", label: "Done", align: "right" },
                ]}
                rows={r.purposes.map((p) => ({
                  purpose: p.purpose === "Not given" ? "Not given on the booking" : p.purpose,
                  visits: String(p.visits),
                  done: String(p.done),
                }))}
                striped={false}
                width={W}
              />
            </Block>
          )}
          <WaitingTable mods={mods(["visits"])} />
        </Section>

        <Section title="02 · Patients">
          <TileRows
            tiles={[
              {
                label: "New patients",
                value: String(n.newPatients),
                note: "Joined in this period",
              },
              { label: "Patients seen", value: String(n.patientsSeen), note: "Had a session done" },
              {
                label: "Discharged",
                value: String(metric("patients", "Discharged")),
                note: "Care finished",
              },
              {
                label: "New referrals",
                value: String(metric("referrals", "New referrals")),
                note: "Came in",
              },
              { label: "Referrals accepted", value: String(metric("referrals", "Accepted")) },
              {
                label: "Need a therapist",
                value: String(r.waiting.length),
                note: "Waiting right now",
              },
              {
                label: "Need attention",
                value: String(r.attention.length),
                note: "From this period",
              },
            ]}
          />
          <Block rows={r.newPatients.length}>
            {r.newPatients.length ? (
              <DataTable
                columns={[
                  { key: "name", label: "New patient", align: "left", bold: true, flex: 2 },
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
              <EmptyNote>No new patients joined in this period.</EmptyNote>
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
          <WaitingTable mods={mods(["referrals", "patients"])} />
        </Section>

        <Section title="03 · Sessions and notes">
          <TileRows
            tiles={[
              { label: "Sessions done", value: String(n.done), note: "Finished visits" },
              { label: "Notes signed", value: String(n.notesSigned), note: "For these sessions" },
              {
                label: "Notes still to sign",
                value: String(unsigned),
                note: "From these sessions",
              },
              {
                label: "Therapists working",
                value: String(n.therapistsWorking),
                note: "Had at least one visit",
              },
            ]}
          />
          <Block rows={r.therapies.length}>
            {r.therapies.length ? (
              <DataTable
                columns={[
                  { key: "therapy", label: "Therapy", align: "left", bold: true, flex: 2.4 },
                  { key: "visits", label: "Visits", align: "right" },
                  { key: "done", label: "Done", align: "right" },
                  { key: "cancelled", label: "Cancelled", align: "right" },
                  { key: "dna", label: "Did not attend", align: "right" },
                  { key: "patients", label: "Patients", align: "right" },
                  { key: "where", label: "Where", align: "left", flex: 3.4 },
                ]}
                rows={r.therapies.map((t) => ({
                  therapy: t.therapy,
                  visits: String(t.visits),
                  done: String(t.done),
                  cancelled: String(t.cancelled),
                  dna: String(t.didNotAttend),
                  patients: String(t.patients),
                  where: wherePlaces(t.places),
                }))}
                striped={false}
                width={W}
              />
            ) : (
              <EmptyNote>No therapies in this period.</EmptyNote>
            )}
          </Block>
          {r.therapists.length > 0 && (
            <Block rows={r.therapists.length}>
              <DataTable
                columns={[
                  { key: "rank", label: "#", align: "right", flex: 0.4 },
                  { key: "name", label: "Therapist", align: "left", bold: true, flex: 2.2 },
                  { key: "therapy", label: "Therapy type", align: "left", flex: 2.2 },
                  { key: "visits", label: "Visits", align: "right" },
                  { key: "done", label: "Sessions done", align: "right" },
                  { key: "patients", label: "Patients", align: "right" },
                  { key: "where", label: "Where", align: "left", flex: 3 },
                ]}
                rows={r.therapists.map((t, i) => ({
                  rank: String(i + 1),
                  name: t.name,
                  therapy: t.therapy,
                  visits: String(t.visits),
                  done: String(t.done),
                  patients: String(t.patients),
                  where: wherePlaces(t.places),
                }))}
                striped={false}
                width={W}
              />
            </Block>
          )}
          <WaitingTable mods={mods(["notes"])} />
        </Section>

        <Section title="04 · Assessments and plans">
          <TileRows
            tiles={[
              ...moduleTiles("assessments", {
                Started: "Assessments started",
                Signed: "Assessments signed",
              }),
              ...moduleTiles("plans", {
                "New plans": "Treatment plans made",
                Approved: "Plans approved",
              }),
              ...moduleTiles("progress", {
                Requested: "Reports asked for",
                Signed: "Reports signed",
              }),
            ]}
          />
          <WaitingTable mods={mods(["assessments", "plans", "progress"])} />
        </Section>

        <Section title="05 · Funding and billing">
          <TileRows tiles={[...moduleTiles("funding"), ...moduleTiles("billing")]} />
          <WaitingTable mods={mods(["funding", "billing"])} />
        </Section>

        <Section title="06 · Staff, tasks and messages">
          <TileRows
            tiles={[...moduleTiles("staff"), ...moduleTiles("tasks"), ...moduleTiles("comms")]}
          />
          <WaitingTable mods={mods(["staff", "tasks", "comms"])} />
        </Section>

        <Section title="07 · Needs action now">
          <TileRows
            tiles={[
              {
                label: "Need action now",
                value: String(alerts.reduce((t, o) => t + o.count, 0)),
                note: "Items waiting across the system",
              },
              { label: "Checks that need action", value: String(alerts.length) },
              { label: "To keep an eye on", value: String(watch.length) },
              {
                label: "Parts all clear",
                value: String(
                  r.system.filter((m) => m.open.every((o) => o.count === 0 || o.level === "calm"))
                    .length,
                ),
                note: `Of ${r.system.length} parts of the system`,
              },
            ]}
          />
          <Block rows={r.system.length}>
            {waitingRows(r.system).filter((x) => x.count !== "0").length ? (
              <DataTable
                columns={waitingCols}
                rows={waitingRows(r.system).filter((x) => x.count !== "0")}
                striped={false}
                width={W}
              />
            ) : (
              <EmptyNote>Nothing is waiting anywhere in the system.</EmptyNote>
            )}
          </Block>
        </Section>

        <Section title={`Every session (${r.visits.length})`}>
          {r.visits.length ? (
            <DataTable
              columns={[
                { key: "when", label: "When", align: "left", flex: 1.6 },
                { key: "ref", label: "Visit", align: "left", keep: true },
                { key: "patient", label: "Patient", align: "left", bold: true, flex: 2 },
                { key: "therapy", label: "Therapy", align: "left", flex: 2 },
                { key: "therapist", label: "Therapist", align: "left", flex: 2 },
                { key: "place", label: "Where", align: "left", flex: 1.3 },
                { key: "purpose", label: "Visit for", align: "left", flex: 1.8 },
                { key: "status", label: "Status", align: "left", flex: 1.2 },
              ]}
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
            "Figures are counted from the live records when this file was made. Waiting right now shows the moment the file was made, whatever days were chosen."
          }
        </Text>
      </DocPage>
    </Doc>
  );
}
