import { Text } from "@react-pdf/renderer";
import { pdfColour as c } from "../theme";
import {
  Callout,
  DataTable,
  Doc,
  DocPage,
  LANDSCAPE_TABLE_WIDTH,
  MetaGrid,
  Section,
  StatTiles,
  TitleBlock,
  type TableColumn,
} from "../components";

type Detail = {
  date: string;
  start: string;
  patient: string;
  mrn: string;
  therapist: string;
  discipline: string;
  setting: string;
  purpose: string;
  status: string;
  minutes: number;
};

export type CustomReportPdf = {
  id: string;
  title: string;
  generatedAt: string;
  filters: string[];
  coverage: { complete: boolean; notes: string[] };
  columns: string[];
  rows: (string | number)[][];
  totals: { label: string; value: string }[];
  detail: Detail[];
  detailCount: number;
  detailTruncated: boolean;
};

/** Detail rows printed in the PDF; the full set stays in the viewer. */
const PDF_DETAIL = 400;

const stamp = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

const detailColumns: TableColumn[] = [
  { key: "date", label: "Date", align: "left" },
  { key: "start", label: "Start", align: "left" },
  { key: "patient", label: "Patient", align: "left", flex: 1.6, bold: true },
  { key: "therapist", label: "Therapist", align: "left", flex: 1.4 },
  { key: "discipline", label: "Discipline", align: "left", flex: 1.4 },
  { key: "setting", label: "Setting", align: "left" },
  { key: "purpose", label: "Purpose", align: "left", flex: 1.4 },
  { key: "status", label: "Status", align: "left" },
  { key: "minutes", label: "Minutes", align: "right" },
];

/**
 * A custom visits report as a PDF, made from one saved result: the same filters, totals and rows
 * the viewer shows, with the generation time, the source and any truncation or missing data.
 */
export function CustomReportDocument({ r }: { r: CustomReportPdf }) {
  const groupColumns: TableColumn[] = r.columns.map((label, i) => ({
    key: `c${i}`,
    label,
    align: i === 0 ? "left" : "right",
    flex: i === 0 ? 2 : 1,
    bold: i === 0,
  }));
  const groupRows = r.rows.map((row) =>
    Object.fromEntries(row.map((v, i) => [`c${i}`, String(v)])),
  );
  const shown = r.detail.slice(0, PDF_DETAIL);
  return (
    <Doc title={r.title} author="Medisense">
      <DocPage
        kind="Visits report"
        footer={`Result ${r.id} · generated ${stamp(r.generatedAt)} · Medisense appointment records`}
        orientation="landscape"
      >
        <TitleBlock title={r.title} subtitle={r.filters.join(" · ")} />
        <MetaGrid
          items={[
            ["Generated", stamp(r.generatedAt)],
            ["Result ID", r.id],
            ["Source", "Medisense appointment records"],
            ["Visits counted", String(r.detailCount)],
          ]}
        />
        <StatTiles tiles={r.totals.map((t) => ({ label: t.label, value: t.value }))} />
        {!r.coverage.complete && (
          <Callout tone="watch" title="Data coverage">
            {r.coverage.notes.join(" ")}
          </Callout>
        )}
        <Section title="Breakdown">
          <DataTable columns={groupColumns} rows={groupRows} width={LANDSCAPE_TABLE_WIDTH} />
        </Section>
        <Section title="Visits">
          {shown.length === 0 ? (
            <Text style={{ fontSize: 10, color: c.ink500 }}>No visits match these filters.</Text>
          ) : (
            <DataTable
              columns={detailColumns}
              rows={shown.map((d) => ({ ...d, minutes: String(d.minutes) }))}
              width={LANDSCAPE_TABLE_WIDTH}
            />
          )}
          {(r.detailCount > shown.length || r.detailTruncated) && (
            <Callout tone="note" title="Not every row is printed">
              {`This PDF lists the first ${shown.length} of ${r.detailCount} visits. The totals above count all of them; the viewer has every row.`}
            </Callout>
          )}
        </Section>
      </DocPage>
    </Doc>
  );
}
