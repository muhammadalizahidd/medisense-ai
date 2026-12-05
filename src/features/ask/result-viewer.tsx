"use client";

import { VisitMixView } from "./visit-mix";
import { ArrowLeft, Download, FileBarChart, Info, RefreshCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import type { CustomResultDto } from "@/lib/ask/contracts";
import { api, ApiError, useResource } from "@/lib/live/client";
import { ErrorNote, Skeleton } from "@/features/live/bits";

type RowsPage = {
  page: number;
  size: number;
  total: number;
  truncated: boolean;
  rows: {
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
  }[];
};

const stamp = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

/**
 * The shared viewer for custom reports (spec §4): the summary and the detail both come from one
 * saved result ID, the PDF is made from that same result, and a refresh makes a new result.
 */
export function ResultViewer({ id }: { id: string }) {
  const router = useRouter();
  const summary = useResource<{ result: CustomResultDto }>(`/api/care/reports/results/${id}`);
  const [page, setPage] = useState(1);
  const rows = useResource<RowsPage>(`/api/care/reports/results/${id}?page=${page}`);
  const [busy, setBusy] = useState(false);

  if (summary.error && !summary.data)
    return <ErrorNote message={summary.error} onRetry={summary.reload} />;
  if (!summary.data) return <Skeleton className="h-[640px]" />;
  const r = summary.data.result;
  const pages = rows.data ? Math.max(1, Math.ceil(rows.data.total / rows.data.size)) : 1;

  return (
    <>
      <PageHeader
        eyebrow="Ask Medisense report"
        leading={
          <ButtonLink size="sm" variant="ghost" href="/care/reports">
            <ArrowLeft className="size-3.5" aria-hidden="true" /> Reports
          </ButtonLink>
        }
        title={r.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-caption">Result {r.id}</span>
            <span>· generated {stamp(r.generatedAt)}</span>
          </span>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const next = await api<{ result: CustomResultDto }>(
                    `/api/care/reports/results/${r.id}`,
                    { body: {} },
                  );
                  router.push(`/care/reports/results/${next.result.id}`);
                } catch (e) {
                  toast(e instanceof ApiError ? e.message : "Couldn't refresh the report.", {
                    tone: "error",
                  });
                  setBusy(false);
                }
              }}
            >
              <RefreshCcw className="size-4" aria-hidden="true" /> Refresh
            </Button>
            <a
              href={`/api/care/reports/results/${r.id}/pdf`}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses({ variant: "primary" })}
            >
              <Download className="size-4" aria-hidden="true" /> Download PDF
            </a>
          </div>
        }
      />

      <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
        <div className="flex flex-wrap gap-1.5">
          {r.filters.map((f) => (
            <span
              key={f}
              className="rounded-full border border-border-strong px-2.5 py-0.5 text-caption text-ink-700"
            >
              {f}
            </span>
          ))}
        </div>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {r.totals.map((t) => (
            <div key={t.label} className="rounded-control bg-sunken px-4 py-3">
              <dt className="label-caps text-ink-500">{t.label}</dt>
              <dd className="mt-1 text-h2 leading-none font-semibold text-ink-900 tabular-nums">
                {t.value}
              </dd>
            </div>
          ))}
        </dl>
        {r.mix && r.mix.length > 0 && (
          <div className="rounded-control border border-border px-4 py-3">
            <VisitMixView mix={r.mix} />
          </div>
        )}
        {!r.coverage.complete && (
          <p className="flex items-start gap-2 rounded-control border border-watch bg-watch-bg px-3 py-2 text-small text-ink-900">
            <Info className="mt-0.5 size-4 flex-none text-watch" aria-hidden="true" />
            {r.coverage.notes.join(" ")}
          </p>
        )}
      </section>

      <section className="overflow-hidden rounded-card border border-border bg-surface">
        <header className="flex items-center gap-3 border-b border-border px-5 py-3.5">
          <FileBarChart className="size-5 text-accent" aria-hidden="true" />
          <h2 className="text-section font-semibold text-ink-900">Breakdown</h2>
        </header>
        {r.rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-small text-ink-500">
            No visits match these filters. This is a real zero from the records.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-small">
              <thead className="bg-sunken">
                <tr>
                  {r.columns.map((c, i) => (
                    <th
                      key={c}
                      className={`px-4 py-2.5 label-caps text-ink-500 ${i ? "text-right" : ""}`}
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.rows.map((row, ri) => (
                  <tr
                    key={ri}
                    className={`border-t border-border ${row[0] === "Total" ? "bg-sunken font-semibold" : ""}`}
                  >
                    {row.map((v, i) => (
                      <td
                        key={i}
                        className={`px-4 py-2.5 ${i ? "text-right tabular-nums" : "font-semibold text-ink-900"}`}
                      >
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-card border border-border bg-surface">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <h2 className="text-section font-semibold text-ink-900">Visits</h2>
          <span className="text-caption text-ink-500">
            {r.detailCount} visit{r.detailCount === 1 ? "" : "s"}
            {r.detailTruncated ? " · showing the first 2,000" : ""}
          </span>
        </header>
        {!rows.data ? (
          rows.error ? (
            <div className="p-4">
              <ErrorNote message={rows.error} onRetry={rows.reload} />
            </div>
          ) : (
            <Skeleton className="m-4 h-48" />
          )
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-small">
                <thead className="bg-sunken">
                  <tr>
                    {[
                      "Date",
                      "Start",
                      "Patient",
                      "Therapist",
                      "Therapy",
                      "Where",
                      "What it was for",
                      "Status",
                      "Minutes",
                    ].map((h) => (
                      <th key={h} className="px-4 py-2.5 label-caps text-ink-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.data.rows.map((d, i) => (
                    <tr key={i} className="border-t border-border">
                      <td className="px-4 py-2">{d.date}</td>
                      <td className="px-4 py-2">{d.start}</td>
                      <td className="px-4 py-2 font-semibold text-ink-900">
                        {d.patient}
                        <span className="block font-mono text-caption font-normal text-ink-500">
                          {d.mrn}
                        </span>
                      </td>
                      <td className="px-4 py-2">{d.therapist}</td>
                      <td className="px-4 py-2">{d.discipline}</td>
                      <td className="px-4 py-2">{d.setting}</td>
                      <td className="px-4 py-2">{d.purpose}</td>
                      <td className="px-4 py-2">
                        <Tag
                          tone={
                            d.status === "Completed"
                              ? "healthy"
                              : d.status === "Booked"
                                ? "available"
                                : "watch"
                          }
                        >
                          {d.status}
                        </Tag>
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{d.minutes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-caption text-ink-500">
              <span>
                Page {page} of {pages}
              </span>
              <span className="flex gap-2">
                <Button size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <Button size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                  Next
                </Button>
              </span>
            </footer>
          </>
        )}
      </section>

      <details className="rounded-card border border-border bg-surface px-5 py-4 text-small text-ink-700">
        <summary className="cursor-pointer font-semibold text-ink-900">
          How these figures are counted
        </summary>
        <ul className="mt-2 list-disc pl-5">
          {r.definitions.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </details>
    </>
  );
}
