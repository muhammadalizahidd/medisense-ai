import { Text, View } from "@react-pdf/renderer";
import {
  AREAS,
  changeLabel,
  placeLabel,
  severityLabel,
  visitStatusLabel,
  type DailyReport,
} from "@/lib/ops-audit/daily";
import { pdfColour } from "../theme";
import {
  Callout,
  DataTable,
  Doc,
  DocPage,
  EmptyNote,
  LANDSCAPE_TABLE_WIDTH,
  LogoHeader,
  Section,
  StatTiles,
  TitleBlock,
  space,
  type TableColumn,
} from "../components";

const when = (iso: string) =>
  `${new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso))} AEST`;
const shortDay = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
const timeOf = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
const checkedAnswer: Record<DailyReport["areas"][number]["coverage"], string> = {
  checked: "Yes, every check ran",
  partial: "Partly, some checks only",
  "not-checked": "No, the checks didn't run",
  off: "Turned off in settings",
};
const areaName = (id: string) => AREAS.find((a) => a.id === id)?.name ?? id;

/**
 * The daily operations report as a PDF: the Medisense mark across the top fifth of page one, then counts and tables
 * only (no written summary): yesterday in numbers, where visits happened, each therapy, every
 * visit, and each area's result. "detail" adds every open finding with its
 * owner and due date, for the people who act on them. Both are the selected revision as stored.
 */
export function DailyReportDocument({
  report: r,
  kind,
  preparedBy,
}: {
  report: DailyReport;
  kind: "summary" | "detail";
  preparedBy: string;
}) {
  const v = r.activity.visits;
  const title = `Daily operations report · ${r.dayLabel}`;
  const footer = `${title} · Revision ${r.revision} · Made ${when(r.generatedAt)} · Confidential`;
  const therapyCols: TableColumn[] = [
    { key: "therapy", label: "Therapy", align: "left", bold: true, flex: 3 },
    { key: "planned", label: "Planned", align: "right" },
    { key: "completed", label: "Done", align: "right" },
    { key: "cancelled", label: "Cancelled", align: "right" },
    { key: "missed", label: "Did not attend", align: "right" },
    { key: "home", label: "Home", align: "right" },
    { key: "school", label: "School", align: "right" },
    { key: "telehealth", label: "Telehealth", align: "right" },
    { key: "other", label: "Other places", align: "right" },
  ];
  const areaCols: TableColumn[] = [
    { key: "area", label: "Part of the work", align: "left", bold: true, flex: 2.6 },
    { key: "team", label: "Who acts", align: "left", flex: 1.8 },
    { key: "coverage", label: "Fully checked?", align: "left", flex: 2.4 },
    { key: "open", label: "To do", align: "right" },
    { key: "fresh", label: "New today", align: "right" },
    { key: "urgent", label: "Urgent", align: "right" },
    { key: "fixed", label: "Fixed", align: "right" },
  ];
  const findingCols: TableColumn[] = [
    { key: "priority", label: "Priority", align: "left", flex: 1.1 },
    { key: "what", label: "What needs doing", align: "left", flex: 7 },
    { key: "area", label: "Part of the work", align: "left", flex: 1.6 },
    { key: "change", label: "Since last report", align: "left", flex: 1.3 },
    { key: "owner", label: "Who acts", align: "left", flex: 1.5 },
    { key: "due", label: "Due", align: "left", flex: 1 },
  ];
  const W = LANDSCAPE_TABLE_WIDTH;
  const places = r.activity.places ?? [];
  const list = r.activity.visitList ?? [];
  const aboutCols: TableColumn[] = [
    { key: "day", label: "Day reviewed", align: "left", flex: 2 },
    { key: "version", label: "Version", align: "left", flex: 2.4 },
    { key: "made", label: "Made", align: "left", flex: 2.4 },
    { key: "compared", label: "Compared with", align: "left", flex: 2 },
    { key: "areas", label: "Areas checked", align: "left", flex: 1.4 },
    { key: "copy", label: "Copy", align: "left", flex: 1.2 },
  ];
  const placeCols: TableColumn[] = [
    { key: "place", label: "Where", align: "left", bold: true, flex: 1.6 },
    { key: "planned", label: "Visits", align: "right" },
    { key: "completed", label: "Done", align: "right" },
    { key: "therapies", label: "Therapies", align: "left", flex: 5 },
  ];
  const visitCols: TableColumn[] = [
    { key: "time", label: "Time", align: "left" },
    { key: "ref", label: "Visit", align: "left", keep: true },
    { key: "patient", label: "Patient", align: "left", bold: true, flex: 2 },
    { key: "therapy", label: "Therapy", align: "left", flex: 2 },
    { key: "therapist", label: "Therapist", align: "left", flex: 2 },
    { key: "place", label: "Where", align: "left", flex: 1.4 },
    { key: "status", label: "Status", align: "left", flex: 1.2 },
  ];
  return (
    <Doc title={title} author={preparedBy}>
      <DocPage kind="Daily operations report" footer={footer} orientation="landscape" band={false}>
        <LogoHeader orientation="landscape" />
        <TitleBlock
          title={title}
          subtitle={`Activity from ${when(r.window.from)} to ${when(r.window.to)} · open work as at ${when(r.cutoff)}`}
        />
        <DataTable
          columns={aboutCols}
          rows={[
            {
              day: `${r.dayLabel} (Brisbane time)`,
              version: `Revision ${r.revision}${r.trigger === "manual" ? `, made by ${r.byName}` : ", daily schedule"}`,
              made: when(r.generatedAt),
              compared: r.comparison
                ? `${r.comparison.dayLabel}${r.comparison.older ? " (older report)" : ""}`
                : "No earlier report",
              areas: `${r.coverage.checked} of ${r.coverage.total}`,
              copy: kind === "summary" ? "Summary" : "Full detail",
            },
          ]}
          striped={false}
          width={W}
        />

        <Section title="Yesterday in numbers">
          <StatTiles
            plain
            tiles={[
              {
                label: "Visits planned",
                value: String(v.planned),
                note: `${v.patients} patients · ${v.therapists} therapists`,
              },
              { label: "Visits done", value: String(v.completed), note: `of ${v.planned} planned` },
              {
                label: "Cancelled",
                value: String(v.cancelled + v.lateCancelled),
                note: `${v.lateCancelled} at late notice`,
              },
              { label: "Did not attend", value: String(v.missed), note: "patient didn't come" },
            ]}
          />
          <View style={{ marginTop: space.sm }}>
            <StatTiles
              plain
              tiles={[
                {
                  label: "New referrals",
                  value: String(r.activity.referrals.received),
                  note: `${r.activity.referrals.accepted} accepted`,
                },
                {
                  label: "Notes signed",
                  value: String(r.activity.notesSigned),
                  note: "session notes",
                },
                {
                  label: "To follow up",
                  value: String(r.counts.open),
                  note: `${r.counts.urgent} urgent · ${r.counts.fresh} new`,
                },
                { label: "Fixed", value: String(r.counts.fixed), note: "since the last report" },
              ]}
            />
          </View>
        </Section>

        <View wrap={false}>
          <Section title="Where visits happened">
            {places.length ? (
              <DataTable
                columns={placeCols}
                rows={places.map((p) => ({
                  place: placeLabel[p.place],
                  planned: String(p.planned),
                  completed: String(p.completed),
                  therapies: p.therapies.map((t) => `${t.therapy} ${t.count}`).join(" · "),
                }))}
                striped={false}
                width={W}
              />
            ) : (
              <EmptyNote>This report was made before visits were counted by place.</EmptyNote>
            )}
          </Section>
        </View>

        <Section title="Therapies and visits">
          {r.activity.therapies.length ? (
            <DataTable
              columns={therapyCols}
              rows={r.activity.therapies.map((t) => ({
                therapy: t.therapy,
                planned: String(t.planned),
                completed: String(t.completed),
                cancelled: String(t.cancelled),
                missed: String(t.missed),
                home: String(t.places?.Home ?? 0),
                school: String(t.places?.School ?? 0),
                telehealth: String(t.places?.Telehealth ?? 0),
                other: String(
                  (t.places?.Daycare ?? 0) +
                    (t.places?.["Day program"] ?? 0) +
                    (t.places?.Community ?? 0),
                ),
              }))}
              striped={false}
              width={W}
            />
          ) : (
            <EmptyNote>No visits were planned for this day.</EmptyNote>
          )}
        </Section>

        <Section title={`Every visit (${list.length || v.planned})`}>
          {list.length ? (
            <DataTable
              columns={visitCols}
              rows={list.map((x) => ({
                time: timeOf(x.start),
                ref: x.ref || "—",
                patient: x.patient,
                therapy: x.therapy,
                therapist: x.therapist,
                place: placeLabel[x.place],
                status: visitStatusLabel[x.status],
              }))}
              striped={false}
              width={W}
            />
          ) : (
            <EmptyNote>
              This report was made before visits were listed. Make a fresh report to see each visit.
            </EmptyNote>
          )}
        </Section>

        <Section title="What was checked">
          <DataTable
            columns={areaCols}
            rows={r.areas.map((a) => ({
              area: areaName(a.id),
              team: AREAS.find((x) => x.id === a.id)?.team ?? "",
              coverage: checkedAnswer[a.coverage],
              open: String(a.open),
              fresh: String(a.fresh),
              urgent: String(a.urgent),
              fixed: String(a.fixed),
            }))}
            striped={false}
            width={W}
          />
          <Text
            style={{ marginTop: space.sm, fontSize: 7.5, color: pdfColour.ink700, lineHeight: 1.5 }}
          >
            {
              "To do: items still waiting for someone to act.   New today: found for the first time in this report.   Urgent: should be done today.   Fixed: cleared since the last report."
            }
          </Text>
          {r.status !== "complete" && (
            <Callout tone="watch" title="Some checks didn't run">
              {
                "Areas marked Partly checked or Not checked can't prove a problem went away; their earlier findings stay open."
              }
            </Callout>
          )}
        </Section>

        {kind === "detail" && (
          <Section title={`Everything to do (${r.findings.length})`}>
            {r.findings.length ? (
              <DataTable
                columns={findingCols}
                rows={r.findings.map((f) => ({
                  priority: severityLabel[f.severity],
                  what: `${f.subject}: ${f.detail}`,
                  area: areaName(f.area),
                  change: changeLabel[f.change],
                  owner: f.owner,
                  due: shortDay(f.due),
                }))}
                striped={false}
                width={W}
              />
            ) : (
              <EmptyNote>Nothing to follow up.</EmptyNote>
            )}
          </Section>
        )}

        <Text
          style={{ marginTop: space.lg, fontSize: 7, color: pdfColour.ink500, lineHeight: 1.4 }}
        >
          {
            "Rules check the live records; they don't certify compliance or clinical readiness. A later change to a record shows in the next report, not in this one."
          }
        </Text>
      </DocPage>
    </Doc>
  );
}
