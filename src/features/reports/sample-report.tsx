"use client";

import { Download, FileDown, FileText } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MedisenseLogo } from "@/components/ui/brand";
import { buttonClasses } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  SAMPLE_THERAPIES,
  sampleReport,
  sampleTherapyOf,
  type SampleReportContent,
} from "@/data/sample-report";
import { PrintButton } from "./print-button";

/**
 * The sample assessment report: pick a therapy type and the report below is written for it. The
 * choice lives in the address (?therapy=…), and the PDF is drawn from the same content.
 */
export function SampleReport() {
  const router = useRouter();
  const pathname = usePathname();
  const therapy = sampleTherapyOf(useSearchParams().get("therapy"));
  const report = sampleReport(therapy);
  const pdf = `/api/care/reports/sample/pdf?therapy=${encodeURIComponent(therapy)}`;

  return (
    <div className="flex flex-col gap-5">
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-5 py-3 print:hidden">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-control bg-accent-fill text-on-accent">
            <FileText className="size-6" strokeWidth={2.1} aria-hidden="true" />
          </span>
          <div>
            <h1 className="type-display text-h2 leading-none text-ink-900">Sample report</h1>
            <p className="mt-1 text-small text-ink-500">{therapy} assessment report template</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-small font-semibold text-ink-700">Therapy type</span>
          <div className="w-60">
            <Select
              aria-label="Therapy type"
              value={therapy}
              onChange={(e) =>
                router.replace(`${pathname}?therapy=${encodeURIComponent(e.target.value)}`, {
                  scroll: false,
                })
              }
            >
              {SAMPLE_THERAPIES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
          <a
            href={pdf}
            target="_blank"
            rel="noreferrer"
            className={buttonClasses({ variant: "secondary", size: "sm" })}
          >
            <FileDown className="size-4" aria-hidden="true" />
            View PDF
          </a>
          <a
            href={`${pdf}&download=1`}
            className={buttonClasses({ variant: "primary", size: "sm" })}
          >
            <Download className="size-4" aria-hidden="true" />
            Download PDF
          </a>
          <PrintButton />
        </div>
      </header>

      <ReportSheet report={report} />
    </div>
  );
}

/** The page itself: A4 proportions, printed as it is shown. */
function ReportSheet({ report: R }: { report: SampleReportContent }) {
  return (
    <article className="mx-auto w-full max-w-[52rem] rounded-card border border-border bg-surface px-10 py-10 text-ink-900 md:px-16 print:max-w-none print:rounded-none print:border-0 print:p-0">
      <div className="flex items-start justify-between gap-6">
        <MedisenseLogo className="h-20" />
        <address className="text-right text-body leading-snug not-italic">
          {R.address.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
          <a href={R.website.href} className="text-accent underline">
            {R.website.label}
          </a>
        </address>
      </div>

      <h2 className="mt-6 border-b-2 border-ink-900 pb-1 text-center text-section leading-snug font-bold tracking-wide uppercase">
        {R.heading.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </h2>

      <table className="mt-8 w-full border-collapse text-small">
        <tbody>
          {R.details.map(([left, right]) => (
            <tr key={left}>
              <th
                scope="row"
                className="w-1/5 border border-ink-700 px-1.5 py-0.5 text-left font-normal"
              >
                {left}
              </th>
              <td className="w-[30%] border border-ink-700 px-1.5 py-0.5" />
              <th
                scope="row"
                className="w-1/5 border border-ink-700 px-1.5 py-0.5 text-left font-normal"
              >
                {right}
              </th>
              <td className="w-[30%] border border-ink-700 px-1.5 py-0.5" />
            </tr>
          ))}
        </tbody>
      </table>

      {R.intro.map((p) => (
        <p key={p.slice(0, 24)} className="mt-5 text-small leading-relaxed italic">
          {p}
        </p>
      ))}

      <div className="mt-5 text-small leading-relaxed text-over">
        <p className="font-semibold italic underline">{R.note.title}</p>
        <p>{R.note.body}</p>
      </div>

      {R.sections.map((s) => (
        <section key={s.title} className="mt-8">
          <h3 className="border border-ink-700 bg-sunken py-0.5 text-center text-body font-semibold tracking-wider">
            {s.title}
          </h3>
          <p className="mt-5 text-small leading-relaxed italic">{s.body}</p>
          <ul className="mt-1 ml-16 list-disc text-small leading-relaxed text-over marker:text-over">
            {s.prompts.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}
