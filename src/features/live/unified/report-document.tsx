import type { ReactNode } from "react";
import { MedisenseLogo } from "@/components/ui/brand";
import { cn } from "@/lib/cn";
import type { AssessDto } from "@/lib/live/assess";
import type { GoalProgressTable } from "@/lib/live/goal-progress";
import { reportPaper, type ClinicalPaper, type ReportPaper } from "@/lib/live/report-paper";

type Section = { key: string; heading: string; body: string; included: boolean; custom?: boolean };

/**
 * The assessment report as the finished document, in the layout of the sample report. The PDF is
 * drawn from the same `reportPaper`, so the two always match. What the record and the therapist
 * filled in is in bold, so it stands apart from the standing text.
 */
export function ReportDocument({
  a,
  sections,
  tables,
  progress = null,
  onEdit,
}: {
  a: AssessDto;
  sections: Section[];
  /** Tables drawn under a section (the COPM ratings, the answers), by section key. */
  tables: Partial<Record<string, ReactNode>>;
  /** How each plan goal moved, session by session, once sessions have been rated. */
  progress?: GoalProgressTable | null;
  /** Opens one section for editing, on a draft. */
  onEdit?: (key: string) => void;
}) {
  const paper = reportPaper(a, sections, new Set(Object.keys(tables)));
  const after = progress && <GoalProgressSection table={progress} />;
  if (paper.clinical)
    return (
      <ClinicalPaperView
        clinical={paper.clinical}
        sections={paper.sections}
        tables={tables}
        onEdit={onEdit}
      >
        {after}
      </ClinicalPaperView>
    );
  return (
    <PaperView paper={paper} tables={tables}>
      {after}
    </PaperView>
  );
}

/** The numbered report: letterhead, the details grid, what was filled in, then the signature. */
export function ClinicalPaperView({
  clinical,
  sections,
  tables,
  onEdit,
  children,
  appendix,
}: {
  clinical: ClinicalPaper;
  sections: ReportPaper["sections"];
  tables: Partial<Record<string, ReactNode>>;
  onEdit?: (key: string) => void;
  children?: ReactNode;
  /** Extra tables after the signature. */
  appendix?: ReactNode;
}) {
  const label =
    "w-[16%] border border-border bg-sunken px-2.5 py-1.5 text-left font-semibold text-ink-900";
  const value = "w-[34%] border border-border px-2.5 py-1.5 text-ink-900";
  return (
    <article
      data-no-photo
      className="w-full rounded-card border border-border bg-surface px-10 py-9 text-ink-900 max-sm:px-4"
    >
      <div className="flex items-center justify-between gap-6 border-b-2 border-ink-900 pb-5">
        <MedisenseLogo className="h-14" />
        <address className="text-right text-caption leading-relaxed text-ink-700 not-italic">
          {clinical.organisation.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </address>
      </div>
      <p className="mt-4 text-center text-caption font-bold tracking-widest text-over uppercase">
        Confidential
      </p>
      <h2 className="text-center text-section font-bold uppercase">{clinical.title}</h2>
      <table className="mt-4 w-full border-collapse text-small">
        <tbody>
          {clinical.details.map(([l1, v1, l2, v2]) => (
            <tr key={l1}>
              <th scope="row" className={label}>
                {l1}
              </th>
              <td className={value}>{v1}</td>
              <th scope="row" className={label}>
                {l2}
              </th>
              <td className={value}>{v2}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {sections.map((s, i) => (
        <section key={s.key} className="mt-5">
          <div className="flex items-end justify-between gap-3 border-b border-ink-900 pb-1">
            <h3 className="text-body font-bold">
              <span className="mr-2 text-accent">{i + 1}</span>
              {s.heading}
            </h3>
            {onEdit && (
              <button
                type="button"
                className="cursor-pointer rounded-control border border-border px-2.5 py-0.5 text-caption font-semibold text-accent hover:bg-sunken"
                aria-label={`Edit ${s.heading}`}
                onClick={() => onEdit(s.key)}
              >
                Edit
              </button>
            )}
          </div>
          {s.body ? (
            <p className="mt-2 font-serif text-small leading-relaxed whitespace-pre-line">
              {s.body}
            </p>
          ) : (
            !tables[s.key] && <p className="mt-2 text-small text-over">Still to write.</p>
          )}
          {tables[s.key] && <div className="mt-2">{tables[s.key]}</div>}
        </section>
      ))}
      {children}
      <dl className="mt-7 grid gap-3 border-t border-border-strong pt-3 text-small sm:grid-cols-3">
        {[
          [clinical.signature.name, clinical.signature.role],
          [clinical.signature.body, clinical.signature.number],
          ["Signed", clinical.signature.signed],
        ].map(([term, detail]) => (
          <div key={term}>
            <dt className="font-bold">{term}</dt>
            <dd className="text-ink-700">{detail}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 border-t border-border pt-2 text-caption text-ink-500">
        {clinical.footnote}
      </p>
      {appendix}
    </article>
  );
}

/**
 * The paper layout itself (the sample report's): header, details table, the standing paragraphs,
 * then each section. The treatment plan uses it too, so the two documents look the same.
 */
export function PaperView({
  paper,
  tables = {},
  children,
}: {
  paper: Pick<ReportPaper, "sample" | "values" | "prompting" | "sections">;
  tables?: Partial<Record<string, ReactNode>>;
  /** Shown after the last section (a signature, for one). */
  children?: ReactNode;
}) {
  const { sample } = paper;
  return (
    <article className="w-full rounded-card border border-border bg-surface px-8 py-10 text-ink-900 md:px-14">
      <div className="flex items-start justify-between gap-6">
        <MedisenseLogo className="h-20" />
        <address className="text-right text-body leading-snug not-italic">
          {sample.address.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
          <a href={sample.website.href} className="text-accent underline">
            {sample.website.label}
          </a>
        </address>
      </div>

      <h2 className="mt-6 border-b-2 border-ink-900 pb-1 text-center text-section leading-snug font-bold tracking-wide uppercase">
        {sample.heading.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </h2>

      <table className="mt-8 w-full border-collapse text-small">
        <tbody>
          {sample.details.map(([left, right]) => (
            <tr key={left}>
              <th
                scope="row"
                className="w-1/5 border border-ink-700 px-1.5 py-0.5 text-left font-normal"
              >
                {left}
              </th>
              <td className="w-[30%] border border-ink-700 px-1.5 py-0.5 font-semibold">
                {paper.values[left] ?? ""}
              </td>
              <th
                scope="row"
                className="w-1/5 border border-ink-700 px-1.5 py-0.5 text-left font-normal"
              >
                {right}
              </th>
              <td className="w-[30%] border border-ink-700 px-1.5 py-0.5 font-semibold">
                {paper.values[right] ?? ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {sample.intro.map((p) => (
        <p key={p.slice(0, 24)} className="mt-5 text-small leading-relaxed italic">
          {p}
        </p>
      ))}

      {paper.prompting && (
        <div className="mt-5 text-small leading-relaxed text-over">
          <p className="font-semibold italic underline">{sample.note.title}</p>
          <p>{sample.note.body}</p>
        </div>
      )}

      {paper.sections.map((s) => (
        <section key={s.key} className="mt-8">
          <h3 className="border border-ink-700 bg-sunken py-0.5 text-center text-body font-semibold tracking-wider">
            {s.heading}
          </h3>
          {s.intro && <p className="mt-4 text-small leading-relaxed italic">{s.intro}</p>}
          {s.body && (
            <p className="mt-3 text-small leading-relaxed font-semibold whitespace-pre-line">
              {s.body}
            </p>
          )}
          {tables[s.key] && <div className="mt-3">{tables[s.key]}</div>}
          {s.prompts.length > 0 && (
            <ul className="mt-1 ml-16 list-disc text-small leading-relaxed text-over marker:text-over">
              {s.prompts.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {children}
    </article>
  );
}

/** The report's session-by-session goal progress, in the paper style of the other sections. */
export function GoalProgressSection({ table }: { table: GoalProgressTable }) {
  const cell = "border border-ink-700 px-1.5 py-1 text-left align-top";
  return (
    <section className="mt-8">
      <h3 className="border border-ink-700 bg-sunken py-0.5 text-center text-body font-semibold tracking-wider">
        Goal Progress
      </h3>
      <p className="mt-4 text-small leading-relaxed italic">
        How each goal moved, as rated by the treating therapist at the end of each session.
      </p>
      <table className="mt-3 w-full border-collapse text-small">
        <thead>
          <tr className="bg-sunken">
            <th scope="col" className={cell}>
              Session
            </th>
            {table.goals.map((g, i) => (
              <th key={g} scope="col" className={cell}>
                Goal {i + 1}: {g}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r) => (
            <tr key={r.session}>
              <th scope="row" className={cn(cell, "font-normal")}>
                {r.session}
                <span className="block text-caption text-ink-500">{r.date}</span>
              </th>
              {r.cells.map((c, i) => (
                <td key={table.goals[i]} className={cn(cell, "font-semibold")}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
