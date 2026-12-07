import { Text } from "@react-pdf/renderer";
import { placeLabel, visitStatusLabel } from "@/lib/ops-audit/daily";
import { type OperationalReport } from "@/lib/ops-audit/operational";
import { pdfColour } from "../theme";
import {
  DataTable,
  Doc,
  DocPage,
  EmptyNote,
  LANDSCAPE_TABLE_WIDTH,
  LogoHeader,
  Section,
  TitleBlock,
  space,
  type TableColumn,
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

const HEADLINES: [keyof OperationalReport["now"], string][] = [
  ["visits", "Visits planned"],
  ["done", "Sessions done"],
  ["cancelled", "Cancelled"],
  ["didNotAttend", "Did not attend"],
  ["booked", "Still booked"],
  ["home", "Home visits"],
  ["school", "School visits"],
  ["telehealth", "Telehealth visits"],
  ["otherPlaces", "Other places"],
  ["newPatients", "New patients"],
  ["patientsSeen", "Patients seen"],
  ["therapistsWorking", "Therapists working"],
  ["notesSigned", "Notes signed"],
];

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
 * The system audit as a PDF: the same live figures as the page for the chosen days, each beside the
 * days just before. Counts and tables only, landscape so every column fits.
 */
export function SystemAuditDocument({
  report: r,
  preparedBy,
}: {
  report: OperationalReport;
  preparedBy: string;
}) {
  const title = `System audit · ${r.label}`;
  const footer = `${title} · Made ${made(r.generatedAt)} · Confidential`;

  const compareCols: TableColumn[] = [
    { key: "what", label: "What", align: "left", bold: true, flex: 3 },
    { key: "now", label: r.label, align: "right", flex: 1.4 },
    { key: "then", label: r.before.label, align: "right", flex: 1.4 },
    { key: "change", label: "Change", align: "right", flex: 1.4 },
  ];
  const placeCols: TableColumn[] = [
    { key: "place", label: "Where", align: "left", bold: true, flex: 1.6 },
    { key: "visits", label: "Visits", align: "right" },
    { key: "done", label: "Done", align: "right" },
    { key: "before", label: "Before", align: "right" },
    { key: "change", label: "Change", align: "right", flex: 1.2 },
    { key: "therapies", label: "Therapies", align: "left", flex: 5 },
  ];
  const purposeCols: TableColumn[] = [
    { key: "purpose", label: "Visit for", align: "left", bold: true, flex: 2.4 },
    { key: "visits", label: "Visits", align: "right" },
    { key: "done", label: "Done", align: "right" },
    { key: "before", label: "Before", align: "right" },
    { key: "change", label: "Change", align: "right", flex: 1.2 },
  ];
  const systemCols: TableColumn[] = [
    { key: "area", label: "Part of the system", align: "left", bold: true, flex: 2 },
    { key: "happened", label: "In this period", align: "left", flex: 4 },
    { key: "waiting", label: "Waiting right now", align: "left", flex: 4 },
  ];
  const therapyCols: TableColumn[] = [
    { key: "therapy", label: "Therapy", align: "left", bold: true, flex: 2.4 },
    { key: "visits", label: "Visits", align: "right" },
    { key: "done", label: "Done", align: "right" },
    { key: "cancelled", label: "Cancelled", align: "right" },
    { key: "dna", label: "Did not attend", align: "right" },
    { key: "patients", label: "Patients", align: "right" },
    { key: "where", label: "Where", align: "left", flex: 3 },
    { key: "before", label: "Visits before", align: "right", flex: 1.2 },
    { key: "change", label: "Change", align: "right" },
  ];
  const therapistCols: TableColumn[] = [
    { key: "rank", label: "#", align: "right", flex: 0.4 },
    { key: "name", label: "Therapist", align: "left", bold: true, flex: 2.2 },
    { key: "therapy", label: "Therapy type", align: "left", flex: 2.2 },
    { key: "visits", label: "Visits", align: "right" },
    { key: "done", label: "Sessions done", align: "right" },
    { key: "patients", label: "Patients", align: "right" },
    { key: "where", label: "Where", align: "left", flex: 3 },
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
  const wherePlaces = (places: Partial<Record<string, number>>) =>
    Object.entries(places)
      .filter(([, n]) => n)
      .map(([p, n]) => `${p} ${n}`)
      .join(" · ");

  return (
    <Doc title={title} author={preparedBy}>
      <DocPage kind="System audit" footer={footer} orientation="landscape" band={false}>
        <LogoHeader orientation="landscape" />
        <TitleBlock
          title={title}
          subtitle={`${r.days === 1 ? "One day" : `${r.days} days`}, compared with ${r.before.label} · Brisbane time`}
        />
        <DataTable
          columns={[
            { key: "period", label: "Period", align: "left", flex: 2 },
            { key: "compared", label: "Compared with", align: "left", flex: 2 },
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

        <Section title="In numbers">
          <DataTable
            columns={compareCols}
            rows={HEADLINES.map(([key, what]) => ({
              what,
              now: String(r.now[key]),
              then: String(r.then[key]),
              change: changeText(r.now[key], r.then[key]),
            }))}
            striped={false}
            width={W}
          />
        </Section>

        <Section title="Visit types: where">
          {r.places.length ? (
            <DataTable
              columns={placeCols}
              rows={r.places.map((p) => ({
                place: placeLabel[p.place],
                visits: String(p.visits),
                done: String(p.done),
                before: String(p.before),
                change: changeText(p.visits, p.before),
                therapies: p.therapies.map((t) => `${t.therapy} ${t.count}`).join(" · ") || "—",
              }))}
              striped={false}
              width={W}
            />
          ) : (
            <EmptyNote>No visits in this period.</EmptyNote>
          )}
        </Section>

        <Section title="Visit types: what for">
          {r.purposes.length ? (
            <DataTable
              columns={purposeCols}
              rows={r.purposes.map((p) => ({
                purpose: p.purpose === "Not given" ? "Not given on the booking" : p.purpose,
                visits: String(p.visits),
                done: String(p.done),
                before: String(p.before),
                change: changeText(p.visits, p.before),
              }))}
              striped={false}
              width={W}
            />
          ) : (
            <EmptyNote>No visits in this period.</EmptyNote>
          )}
        </Section>

        <Section title="Every part of the system">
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
        </Section>

        <Section title="Therapy types">
          {r.therapies.length ? (
            <DataTable
              columns={therapyCols}
              rows={r.therapies.map((t) => ({
                therapy: t.therapy,
                visits: String(t.visits),
                done: String(t.done),
                cancelled: String(t.cancelled),
                dna: String(t.didNotAttend),
                patients: String(t.patients),
                where: wherePlaces(t.places),
                before: String(t.before),
                change: changeText(t.visits, t.before),
              }))}
              striped={false}
              width={W}
            />
          ) : (
            <EmptyNote>No therapies in this period.</EmptyNote>
          )}
        </Section>

        <Section title="Therapists, most sessions first">
          {r.therapists.length ? (
            <DataTable
              columns={therapistCols}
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
          ) : (
            <EmptyNote>No therapists had visits in this period.</EmptyNote>
          )}
        </Section>

        <Section title={`New patients (${r.newPatients.length})`}>
          {r.newPatients.length ? (
            <DataTable
              columns={[
                { key: "name", label: "Patient", align: "left", bold: true, flex: 2 },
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
        </Section>

        <Section title={`Patients who need a therapist (${r.waiting.length})`}>
          {r.waiting.length ? (
            <DataTable
              columns={[
                { key: "name", label: "Patient", align: "left", bold: true, flex: 2 },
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
          ) : (
            <EmptyNote>Every patient has a therapist.</EmptyNote>
          )}
        </Section>

        <Section title={`Patients who need attention (${r.attention.length})`}>
          {r.attention.length ? (
            <DataTable
              columns={[
                { key: "kind", label: "Why", align: "left", bold: true, flex: 1.4 },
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
          ) : (
            <EmptyNote>No patients need attention in this period.</EmptyNote>
          )}
        </Section>

        <Section title={`Every session (${r.visits.length})`}>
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
