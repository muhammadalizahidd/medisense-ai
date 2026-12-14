"use client";

import { CaretDownIcon, CaretUpIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { RuleMark } from "@/components/ai/provenance";
import { cn } from "@/lib/cn";
import { instruments, templates } from "@/lib/live/assess";
import {
  activeSections,
  areaOf,
  assessAreas,
  sectionItems,
  keyOf,
  levelOptions,
  optionsOf,
  sectionName,
  sectionNote,
  sectionProgress,
  selectedOf,
  type OtFlow,
  type Question,
} from "@/lib/live/ot-flow";
import { ObservedRows, ScoreRows } from "./also-record";
import { Chip, Lab, Pills, SaveText, Scale, note } from "./bits";
import { useUnified } from "./context";
import { ItemFields, itemStatus } from "./item-row";
import { OBSERVED, SCORES, followUps, leftIn, openRow, rowsOf } from "./flat-questions";

/** The standardised tools linked to this assessment; COPM and goal scaling have their own places. */
export function toolsFor(templateId: string) {
  const ids = templates.find((t) => t.id === templateId)?.instruments ?? [];
  return instruments.filter((i) => ids.includes(i.id) && !["copm", "gas"].includes(i.id));
}

/** The second step: the areas down the left, and one question open at a time on the right. */
export function AssessStep() {
  const { a, f, spot, setSpot, go } = useUnified();
  const bank = assessAreas(f);
  // Core and condition questions that aren't one of the areas, still there to answer.
  const rest = activeSections(f).filter((id) => !bank.includes(id));
  const observed = a.observations.filter((o) => o.accepted).length;
  const hasTools = toolsFor(a.templateId).length > 0 || a.scores.length > 0;
  const extra = [
    ...rest.map((id) => {
      const p = sectionProgress(id, f);
      return { id, name: sectionName(id), count: `${p.done} of ${p.total}` };
    }),
    { id: OBSERVED, name: "Observed activities", count: `${observed} added` },
    ...(hasTools
      ? [{ id: SCORES, name: "Standardised assessments", count: `${a.scores.length} added` }]
      : []),
  ];
  const known = bank.includes(spot.area) || extra.some((x) => x.id === spot.area);
  const select = (id: string) =>
    rest.includes(id) || bank.includes(id) ? open(id) : setSpot({ area: id, row: "" });
  const area = known ? spot.area : (bank[0] ?? "");
  const open = (id: string) => setSpot({ area: id, row: openRow(id, f)?.id ?? "" });
  return (
    <section className="rounded-card border border-border bg-surface p-5 max-sm:p-4">
      <div className="grid gap-x-4.5 gap-y-5 md:grid-cols-[13.5rem_minmax(0,1fr)] 2xl:grid-cols-[15.5rem_minmax(0,1fr)]">
        <nav
          aria-label="Areas"
          className="no-scrollbar flex min-w-0 gap-1 max-md:overflow-x-auto md:flex-col"
        >
          <ListLabel>Your areas</ListLabel>
          {bank.map((id) => {
            const p = sectionProgress(id, f);
            return (
              <AreaButton
                key={id}
                name={sectionName(id)}
                count={`${p.done} of ${p.total}`}
                on={id === area}
                onClick={() => open(id)}
              />
            );
          })}
          <ListLabel className="md:mt-4">Also record</ListLabel>
          {extra.map((x) => (
            <AreaButton
              key={x.id}
              name={x.name}
              count={x.count}
              on={x.id === area}
              onClick={() => select(x.id)}
            />
          ))}
        </nav>
        <div className="min-w-0">
          {area === OBSERVED ? (
            <AreaPanel
              id="fi-observed"
              title="Observed activities"
              done={`${observed} added`}
              sub="What you saw the patient do. Open an activity to record it."
            >
              <ObservedRows />
            </AreaPanel>
          ) : area === SCORES ? (
            <AreaPanel
              id="fi-tools"
              title="Standardised assessments"
              done={`${a.scores.length} added`}
              sub="Enter the score you calculated. The platform doesn't interpret scores or apply cut-offs."
            >
              <ScoreRows tools={toolsFor(a.templateId)} />
            </AreaPanel>
          ) : (
            <BankArea id={area} />
          )}
          {!f.scenarios.length && (
            <p className={cn(note, "mt-3")}>
              Only the core questions are shown.{" "}
              <button
                type="button"
                className="cursor-pointer font-semibold text-accent underline-offset-2 hover:underline"
                onClick={() => go("scenario")}
              >
                Pick the areas
              </button>{" "}
              to add their questions.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function ListLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "mb-1 text-label font-bold tracking-[0.06em] text-ink-500 uppercase max-md:sr-only",
        className,
      )}
    >
      {children}
    </p>
  );
}

function AreaButton({
  name,
  count,
  on,
  onClick,
}: {
  name: string;
  count: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-current={on ? "true" : undefined}
      onClick={onClick}
      className={cn(
        "flex min-h-10.5 flex-none cursor-pointer items-center justify-between gap-3 rounded-control px-3 py-2 text-left transition-colors duration-(--duration-fast)",
        on ? "bg-accent-tint" : "hover:bg-sunken",
      )}
    >
      <span className={cn("text-small text-ink-900", on ? "font-bold" : "font-medium")}>
        {name}
      </span>
      <span className="flex-none text-caption whitespace-nowrap text-ink-500 tabular-nums">
        {count}
      </span>
    </button>
  );
}

function AreaPanel({
  id,
  title,
  done,
  sub,
  children,
}: {
  id: string;
  title: string;
  done: string;
  sub?: string;
  children: ReactNode;
}) {
  return (
    <div id={id} className="scroll-mt-40">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-section font-bold text-ink-900">{title}</h2>
        <span className="flex-none text-small text-ink-500 tabular-nums">{done}</span>
      </div>
      {sub && <p className="mt-0.5 text-small text-ink-500">{sub}</p>}
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </div>
  );
}

/** One row of an area: closed it shows what is recorded, open it shows the fields. */
export function Row({
  id,
  title,
  open,
  onToggle,
  summary,
  status,
  children,
}: {
  id: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  summary?: string;
  status?: ReactNode;
  children: ReactNode;
}) {
  const panel = `${id}-fields`;
  return (
    <section id={id} className="scroll-mt-40 rounded-(--radius-field) border border-border">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? panel : undefined}
          onClick={(e) => {
            const row = e.currentTarget;
            onToggle();
            // The row above may have just closed, which moves this one up the page.
            requestAnimationFrame(() =>
              row.closest("section")?.scrollIntoView({ block: "nearest" }),
            );
          }}
          className={cn(
            "flex min-h-12.5 w-full cursor-pointer items-center justify-between gap-4 rounded-(--radius-field) px-4 text-left transition-colors duration-(--duration-fast)",
            open ? "pt-3.5 pb-2" : "py-3 hover:bg-sunken",
          )}
        >
          <span className="text-body font-bold text-ink-900">{title}</span>
          <span className="flex max-w-[58%] min-w-0 flex-none items-center gap-2.5">
            {!open && summary && (
              <span className="truncate text-small font-normal text-ink-500">{summary}</span>
            )}
            {!open && status}
            {open ? (
              <CaretUpIcon weight="fill" className="size-3 flex-none text-ink-900" aria-hidden />
            ) : (
              <CaretDownIcon weight="fill" className="size-3 flex-none text-ink-900" aria-hidden />
            )}
          </span>
        </button>
      </h3>
      {open && (
        <div id={panel} className="px-4 pb-4">
          {children}
        </div>
      )}
    </section>
  );
}

function BankArea({ id }: { id: string }) {
  const { f, spot, setSpot } = useUnified();
  const p = sectionProgress(id, f);
  const rows = rowsOf(id, f);
  const items = sectionItems(id);
  // Before anything is picked in this area (a link straight to it), the first one to do is open.
  const openId = spot.area === id ? spot.row : openRow(id, f)?.id;
  return (
    <AreaPanel
      id={`sec-${id}`}
      title={sectionName(id)}
      done={`${p.done} of ${p.total} done`}
      sub={sectionNote(id)}
    >
      {items.map((x) => {
        const open = x.id === openId;
        return (
          <Row
            key={x.id}
            id={`q-${x.id}`}
            title={x.name}
            open={open}
            onToggle={() => setSpot({ area: id, row: open ? "" : x.id })}
            {...itemStatus(f.items[x.id], f.answers[x.id])}
          >
            <ItemFields id={x.id} name={x.name} />
          </Row>
        );
      })}
      {rows.map((q) => {
        const open = q.id === openId;
        return (
          <QuestionRow
            key={q.id}
            q={q}
            open={open}
            onToggle={() => setSpot({ area: id, row: open ? "" : q.id })}
          />
        );
      })}
    </AreaPanel>
  );
}

/** A saved answer in a few words, for a closed row. */
function answerText(q: Question, f: OtFlow) {
  const v = f.answers[q.id];
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "number") return `${v} of 10`;
  return v ?? "";
}

function QuestionRow({ q, open, onToggle }: { q: Question; open: boolean; onToggle: () => void }) {
  const { f } = useUnified();
  const summary = answerText(q, f);
  const left = leftIn(q, f);
  const optional = q.type === "text" && q.id.endsWith(":notes");
  return (
    <Row
      id={`q-${q.id}`}
      title={q.t}
      open={open}
      onToggle={onToggle}
      summary={summary}
      status={
        left > 0 && <Chip>{optional ? "Optional" : summary ? `${left} to do` : "To do"}</Chip>
      }
    >
      <Lab aside={q.hint}>{answerLabel(q)}</Lab>
      <Answer q={q} />
      <Flags q={q} />
      {q.id === "copm" ? (
        <CopmRatings />
      ) : (
        followUps(q, f).map((group) =>
          group.questions.map((x, i) => (
            <div key={`${group.because}-${x.id}`} className="mt-4">
              <Lab
                aside={[i === 0 && `because you chose “${group.because}”`, x.hint]
                  .filter(Boolean)
                  .join(" · ")}
              >
                {x.t}
              </Lab>
              <Answer q={x} />
              <Flags q={x} />
            </div>
          )),
        )
      )}
    </Row>
  );
}

/** The small heading over an answer; the question itself is the row's title. */
function answerLabel(q: Question) {
  if (q.o === levelOptions) return "Help needed";
  if (q.type === "text") return q.id.endsWith(":notes") ? "Note" : "Answer";
  if (q.type === "num") return "Pain level";
  return q.type === "many" ? "Choose all that apply" : "Choose one";
}

function Flags({ q }: { q: Question }) {
  const { f } = useUnified();
  const flags = selectedOf(q, f.answers)
    .map((o) => q.flag?.[o])
    .filter((x): x is string => Boolean(x));
  const v = f.answers[q.id];
  if (q.type === "num" && q.hi && typeof v === "number" && v >= q.hi.n) flags.push(q.hi.flag);
  if (!flags.length) return null;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-2 text-caption text-ink-700">
      <RuleMark />
      {[...new Set(flags)].join(" · ")}
    </p>
  );
}

function Answer({ q }: { q: Question }) {
  const { f, answer, locked } = useUnified();
  const v = f.answers[q.id];
  // Pain is the only number the bank asks for outside the COPM ratings.
  if (q.type === "num")
    return (
      <RatingScale
        label={q.t}
        low="No pain"
        high="Worst pain"
        from={0}
        value={typeof v === "number" ? v : null}
        disabled={locked}
        onChange={(n) => answer(q.id, n)}
      />
    );
  if (q.type === "text")
    return (
      <SaveText
        label={q.t}
        value={typeof v === "string" ? v : ""}
        disabled={locked}
        onSave={(t) => answer(q.id, t.trim() ? t : null)}
      />
    );
  return (
    <Pills
      multi={q.type === "many"}
      tick={false}
      label={q.t}
      options={optionsOf(q, f)}
      value={selectedOf(q, f.answers)}
      disabled={locked}
      onChange={(next) =>
        answer(q.id, Array.isArray(next) ? (next.length ? next : null) : next || null)
      }
    />
  );
}

/** A row of numbers with what the two ends mean written underneath. */
function RatingScale({
  label,
  low,
  high,
  from,
  value,
  disabled,
  onChange,
}: {
  label: string;
  low: string;
  high: string;
  from: 0 | 1;
  value: number | null;
  disabled: boolean;
  onChange: (n: number | null) => void;
}) {
  const oneToTen = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  // The server accepts 0, so an old 0 keeps its button rather than disappearing.
  const values = from === 0 || value === 0 ? [0, ...oneToTen] : oneToTen;
  return (
    <div>
      <Scale
        label={`${label}: ${values[0]} is ${low.toLowerCase()}, 10 is ${high.toLowerCase()}`}
        values={values}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
      <p className="mt-1 flex justify-between gap-3 text-caption text-ink-500" aria-hidden="true">
        <span>
          {from} = {low}
        </span>
        <span>10 = {high}</span>
      </p>
    </div>
  );
}

const ratings = [
  {
    k: "I",
    name: "Importance",
    ask: "How important is it?",
    low: "Not important",
    high: "Extremely important",
  },
  {
    k: "P",
    name: "Performance",
    ask: "How well do you do it now?",
    low: "Not able to",
    high: "Very well",
  },
  {
    k: "S",
    name: "Satisfaction",
    ask: "How satisfied are you with how it is done?",
    low: "Not satisfied",
    high: "Very satisfied",
  },
] as const;

/** Importance, performance and satisfaction for each chosen activity, rated by the patient. */
function CopmRatings() {
  const { f, answer, locked } = useUnified();
  const chosen = f.answers.copm;
  if (!Array.isArray(chosen) || !chosen.length) return null;
  const rated = (k: string) => {
    const v = f.answers[k];
    return typeof v === "number" ? v : null;
  };
  return (
    <div className="mt-5 border-t border-border pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-body font-bold text-ink-900">Rate each activity from 1 to 10</h4>
        <Chip tone="healthy">becomes the goal baseline</Chip>
      </div>
      <p className="mt-0.5 text-small text-ink-500">
        The patient gives the ratings (Canadian Occupational Performance Measure). Performance and
        satisfaction are rated again at review.
      </p>
      {chosen.map((act) => (
        <fieldset
          key={act}
          className="mt-3 min-w-0 rounded-(--radius-field) border border-border px-4 pt-2 pb-3.5"
        >
          <legend className="px-1 text-small font-bold text-ink-900">
            {act}
            {areaOf[act] && <span className="font-normal text-ink-500"> · {areaOf[act]}</span>}
          </legend>
          <div className="flex flex-col gap-3.5">
            {ratings.map(({ k, name, ask, low, high }) => (
              <div key={k} className="grid gap-x-4 gap-y-1.5 lg:grid-cols-[11rem_minmax(0,1fr)]">
                <p className="pt-0.5 leading-tight">
                  <span className="block text-small font-semibold text-ink-900">{name}</span>
                  <span className="text-caption text-ink-500">{ask}</span>
                </p>
                <RatingScale
                  label={`${act}, ${name.toLowerCase()}`}
                  low={low}
                  high={high}
                  from={1}
                  value={rated(`c${k}${keyOf(act)}`)}
                  disabled={locked}
                  onChange={(v) => answer(`c${k}${keyOf(act)}`, v)}
                />
              </div>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
