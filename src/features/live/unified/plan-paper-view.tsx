import { cn } from "@/lib/cn";
import type { PlanBlock, PlanPaper } from "@/lib/live/plan-paper";

/** The plan on paper, as the PDF draws it. */
export function PlanPaperView({ paper }: { paper: PlanPaper }) {
  const { signature } = paper;
  return (
    <article
      data-no-photo
      className="mx-auto w-full max-w-230 rounded-card border border-border bg-surface px-12 py-11 text-ink-900 max-sm:px-4"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-label font-bold tracking-[0.06em] text-accent uppercase">
            Medisense · Allied Health
          </p>
          <h2 className="mt-1.5 text-h2 font-bold">{paper.title}</h2>
        </div>
        <p className="text-right text-caption text-ink-500">
          {paper.reference}
          <br />
          {paper.date}
        </p>
      </header>
      {paper.sections.map((s) => (
        <section key={s.heading} className="mt-6">
          <h3 className="border-b border-border pb-1.5 text-label font-bold tracking-[0.06em] text-accent uppercase">
            {s.heading}
          </h3>
          <div className="mt-2.5">
            {s.block ? (
              <Block block={s.block} />
            ) : (
              <p className="text-small text-over">Still to write: {s.missing}.</p>
            )}
          </div>
        </section>
      ))}
      <footer className="mt-8 border-t border-border pt-4">
        {!signature.line.includes("not signed") && (
          <p className="font-serif text-h2 text-ink-900">{signature.name}</p>
        )}
        <p className="mt-1 text-small">
          <span className="font-bold">{signature.name}</span> · {signature.role}
        </p>
        <div className="mt-0.5 flex flex-wrap justify-between gap-2 text-caption text-ink-500">
          <span>{signature.line}</span>
          {signature.sentTo && <span>Sent to: {signature.sentTo}</span>}
        </div>
      </footer>
    </article>
  );
}

function Block({ block }: { block: PlanBlock }) {
  if (block.kind === "text")
    return <p className="text-small leading-relaxed whitespace-pre-line">{block.text}</p>;
  if (block.kind === "facts")
    return (
      <dl className="grid gap-x-8 gap-y-1.5 text-small sm:grid-cols-2">
        {block.facts.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
            <dt className="text-ink-500">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    );
  const cell = "border border-border px-2.5 py-2 text-left align-top";
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-small">
        <thead className="bg-sunken">
          <tr>
            {block.columns.map((c) => (
              <th
                key={c.label}
                scope="col"
                className={cn(cell, "text-label font-bold text-ink-500 uppercase")}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, i) => (
            <tr key={i}>
              {row.map((value, j) => (
                <td key={j} className={cn(cell, j === block.strong && "font-bold")}>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
