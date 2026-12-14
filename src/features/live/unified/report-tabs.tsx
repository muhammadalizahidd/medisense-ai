"use client";

import {
  Check,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { RuleMark, Signature } from "@/components/ai/provenance";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DateInput } from "@/components/ui/date-picker";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import {
  activeSections,
  actionOwners,
  answerRows,
  escalations,
  isEscalation,
  itemRows,
  limitOptions,
  nextSteps,
  phrases,
  ratedCopm,
  reportBlockers,
  reportSections,
  ruleResults,
  sectionName,
  strengthOptions,
} from "@/lib/live/ot-flow";
import { recommendationOptions } from "@/lib/live/assess-items";
import { otContext } from "@/lib/live/ot-report";
import { dayOnly, when } from "../ops-bits";
import { th, td } from "../funding-bits";
import {
  AddPill,
  Lab,
  Pills,
  Required,
  SaveText,
  Tick,
  UCard,
  alertNote,
  goodNote,
  note,
} from "./bits";
import { useUnified } from "./context";
import { ReportDocument } from "./report-document";
import { practitioner, type Discipline } from "@/lib/live/catalogue";

const sentence = (d: string) => d.charAt(0) + d.slice(1).toLowerCase();
import { goalProgressTable } from "@/lib/live/goal-progress";

/* ------------------------------------------------------------------ findings */

/** One thing the rules suggest, with the answer it came from. */
const suggestion =
  "flex w-full items-start gap-2.5 rounded-(--radius-field) border border-dashed px-3.5 py-3 text-left text-small";

export function FindingsTab() {
  const { f, patch, locked } = useUnified();
  const { flags, recs } = ruleResults(f);
  const { a } = useUnified();
  const usual = recommendationOptions(a.discipline);
  const own = f.recommendations.filter((x) => !usual.includes(x));
  const [adding, setAdding] = useState("");
  const [open, setOpen] = useState(false);
  const addOwn = () => {
    const x = adding.trim();
    if (x && !f.recommendations.includes(x)) patch({ recommendations: [...f.recommendations, x] });
    setAdding("");
    setOpen(false);
  };
  return (
    <div className="flex flex-col gap-3.5">
      <UCard
        title={
          <span className="flex flex-wrap items-center gap-3">
            Suggested from your answers <RuleMark />
          </span>
        }
        action={<span className="text-small text-ink-500">Tick the ones that fit</span>}
      >
        {flags.length + recs.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {flags.map((x) => (
              <li
                key={x.text}
                className={cn(
                  suggestion,
                  isEscalation(x.text)
                    ? "border-over/50 bg-over-bg"
                    : "border-accent-fill/50 bg-accent-tint/40",
                )}
              >
                <TriangleAlert
                  className={cn(
                    "mt-px size-4 flex-none",
                    isEscalation(x.text) ? "text-over" : "text-watch",
                  )}
                  aria-hidden="true"
                />
                <span className="text-ink-900">
                  <span className="sr-only">Flag: </span>
                  <span className="font-bold">{x.text}</span> · {x.from.join("; ")}
                </span>
              </li>
            ))}
            {recs.map((r) => {
              const on = f.recsAgreed.includes(r.text);
              return (
                <li key={r.text}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    disabled={locked}
                    onClick={() =>
                      patch({
                        recsAgreed: on
                          ? f.recsAgreed.filter((x) => x !== r.text)
                          : [...f.recsAgreed, r.text],
                      })
                    }
                    className={cn(
                      suggestion,
                      "cursor-pointer border-accent-fill/50 bg-accent-tint/40 text-ink-900 transition-colors duration-(--duration-fast) hover:bg-accent-tint disabled:cursor-not-allowed",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 flex size-4 flex-none items-center justify-center rounded-[4px] border",
                        on
                          ? "border-accent-fill bg-accent-fill text-on-accent"
                          : "border-border-strong bg-surface",
                      )}
                    >
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    <span>
                      <span className="font-bold">{r.text}</span> · {r.from.join("; ")}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-small text-ink-500">No suggestions from the answers yet.</p>
        )}
      </UCard>

      <UCard title="Strengths">
        <Pills
          multi
          tick={false}
          label="Strengths"
          options={strengthOptions}
          value={f.strengths}
          disabled={locked}
          onChange={(v) => patch({ strengths: [v].flat() })}
        />
        <Lab>Limits of this assessment</Lab>
        <Pills
          multi
          tick={false}
          label="Limits of this assessment"
          options={[...limitOptions, "None"]}
          value={f.limits}
          disabled={locked}
          onChange={(v) => patch({ limits: [v].flat() })}
        />
      </UCard>

      <UCard
        id="fi-interp"
        title={
          <>
            Clinical interpretation
            <Required />
          </>
        }
        action={
          <span className="text-small text-ink-500">In your own words · AI never writes this</span>
        }
      >
        <SaveText
          label="Clinical interpretation"
          rows={4}
          value={f.interpretation}
          disabled={locked}
          onSave={(t) => patch({ interpretation: t })}
          placeholder="What the findings mean for this patient's daily life"
        />
        {!locked && (
          <details className="mt-2">
            <summary className="cursor-pointer text-caption font-semibold text-ink-700">
              Quick phrases
            </summary>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {phrases.map((p) => (
                <AddPill
                  key={p}
                  onClick={() =>
                    patch({
                      interpretation: `${f.interpretation.trim()}${f.interpretation.trim() ? " " : ""}${p}`,
                    })
                  }
                >
                  <Plus className="size-3" aria-hidden="true" /> {p}
                </AddPill>
              ))}
            </div>
          </details>
        )}
        <Lab>Recommendations</Lab>
        <div className="flex flex-wrap items-center gap-1.5">
          <Pills
            multi
            tick={false}
            label="Recommendations"
            options={[...usual, ...own]}
            value={f.recommendations}
            disabled={locked}
            onChange={(v) => patch({ recommendations: [v].flat() })}
          />
          {!locked &&
            (open ? (
              <input
                autoFocus
                className={cn(inputClass, "max-w-72")}
                aria-label="Add a recommendation"
                placeholder="Type it, then press Enter"
                maxLength={200}
                value={adding}
                onChange={(e) => setAdding(e.target.value)}
                onBlur={addOwn}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") setAdding("");
                }}
              />
            ) : (
              <AddPill disabled={f.recommendations.length >= 30} onClick={() => setOpen(true)}>
                <Plus className="size-3.5" aria-hidden="true" /> Add
              </AddPill>
            ))}
        </div>
        <div id="fi-next" className="mt-4 scroll-mt-40">
          <Lab>Agreed next step</Lab>
          <Pills
            label="Agreed next step"
            options={nextSteps}
            value={f.nextStep}
            disabled={locked}
            onChange={(v) => patch({ nextStep: [v].flat()[0] ?? "" })}
          />
          {f.nextStep && f.nextStep !== "No follow-up planned" && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <Lab>Who</Lab>
                <Pills
                  label="Who"
                  options={actionOwners}
                  value={f.nextOwner}
                  disabled={locked}
                  onChange={(v) => patch({ nextOwner: [v].flat()[0] ?? "" })}
                />
              </div>
              <div>
                <Lab>By when</Lab>
                <DateInput
                  aria-label="Due date"
                  value={f.nextDue}
                  disabled={locked}
                  onChange={(e) => patch({ nextDue: e.target.value })}
                />
              </div>
            </div>
          )}
          {f.nextStep === "Start treatment plan" && (
            <p className="mt-3 text-small text-ink-500">
              Signing the report starts a draft treatment plan in Plan & goals.
            </p>
          )}
        </div>
      </UCard>
    </div>
  );
}

export function CopmTable({
  rows,
  rescore,
}: {
  rows: ReturnType<typeof ratedCopm>;
  rescore?: Record<string, { p?: number; s?: number }>;
}) {
  return (
    <div className="overflow-x-auto rounded-control border border-border">
      <table className="w-full text-small">
        <thead className="bg-sunken">
          <tr>
            <th className={th}>Activity</th>
            <th className={cn(th, "text-right")}>Importance</th>
            <th className={cn(th, "text-right")}>Performance</th>
            <th className={cn(th, "text-right")}>Satisfaction</th>
            {rescore && <th className={cn(th, "text-right")}>Now</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.activity} className="border-t border-border">
              <td className={td}>
                <span className="font-semibold text-ink-900">{r.activity}</span>
                <span className="block text-caption text-ink-500">{r.area}</span>
              </td>
              <td className={cn(td, "text-right tabular-nums")}>{r.importance ?? "–"}</td>
              <td className={cn(td, "text-right tabular-nums")}>{r.performance ?? "–"}</td>
              <td className={cn(td, "text-right tabular-nums")}>{r.satisfaction ?? "–"}</td>
              {rescore && (
                <td className={cn(td, "text-right tabular-nums")}>
                  {rescore[r.activity]?.p ?? "–"} / {rescore[r.activity]?.s ?? "–"}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ report */

export function ReportTab() {
  const { a, f, act, patch, locked, go, plan, sessions } = useUnified();
  const progress = goalProgressTable(
    (plan?.goals ?? []).filter((g) => !["Discontinued", "Revised"].includes(g.state)),
    sessions,
    dayOnly,
  );
  const ctx = otContext(a);
  const list = reportSections(f, ctx);
  const copm = ratedCopm(f);
  const answers = activeSections(f)
    .map((id) => ({ id, rows: answerRows(id, f) }))
    .filter((x) => x.rows.length);
  const [heading, setHeading] = useState("");
  const [body, setBody] = useState("");
  // The finished document shows first; the section fields open with Edit report.
  const [editing, setEditing] = useState(false);
  const [reopening, setReopening] = useState(false);
  const pdf = `/api/care/assessments/${a.id}/pdf`;
  // Two frames: the section cards have to be drawn before one can be scrolled to.
  const editSection = (key: string) => {
    setEditing(true);
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document.getElementById(`rs-${key}`)?.scrollIntoView({ block: "center" }),
      ),
    );
  };
  const results = itemRows(f);
  const grouped = answers.map((x) => (
    <div key={x.id} className="mt-3 first:mt-0">
      <p className="mb-1 text-caption font-semibold text-ink-700">{sectionName(x.id)}</p>
      <dl className="grid gap-x-4 gap-y-1 text-small md:grid-cols-[1fr_1fr]">
        {x.rows.map(([q, ans]) => (
          <div key={q} className="contents">
            <dt className="text-ink-500">{q}</dt>
            <dd className="text-ink-900">{ans}</dd>
          </div>
        ))}
      </dl>
    </div>
  ));
  const answersTable = (
    <>
      {results.length > 0 && <ResultsTable rows={results} />}
      {grouped}
    </>
  );
  const tables: Partial<Record<string, ReactNode>> = {};
  for (const s of list) {
    if (s.table === "copm" && copm.length) tables[s.key] = <CopmTable rows={copm} />;
    if (s.table === "answers" && (answers.length || results.length)) tables[s.key] = answersTable;
  }
  return (
    <div className="flex flex-col gap-4">
      <UCard
        title="Assessment report"
        sub={
          editing
            ? "Edit any section, leave out what doesn't apply, or add your own. Changes show in the report straight away."
            : "Built from your answers · looks exactly like the PDF"
        }
        action={
          <div className="flex flex-wrap gap-2">
            {a.signed && a.canReopen && (
              <Button size="sm" variant="primary" onClick={() => setReopening(true)}>
                <Pencil className="size-3.5" aria-hidden="true" /> Edit report
              </Button>
            )}
            {!locked && (
              <Button
                size="sm"
                variant={editing ? "soft" : "primary"}
                onClick={() => setEditing((e) => !e)}
              >
                {editing ? (
                  <>
                    <FileText className="size-3.5" aria-hidden="true" /> View report
                  </>
                ) : (
                  <>
                    <Pencil className="size-3.5" aria-hidden="true" /> Edit report
                  </>
                )}
              </Button>
            )}
            <ButtonLink size="sm" variant="soft" href={pdf} target="_blank" rel="noopener">
              <FileText className="size-3.5" aria-hidden="true" />
              {a.signed ? "Open PDF" : "Preview PDF"}
              <ExternalLink className="size-3" aria-hidden="true" />
            </ButtonLink>
          </div>
        }
      ></UCard>
      {!editing && (
        <ReportDocument
          a={a}
          sections={list}
          tables={tables}
          progress={progress}
          onEdit={locked ? undefined : editSection}
        />
      )}
      {editing &&
        list.map((s, i) => (
          <UCard
            key={s.key}
            id={`rs-${s.key}`}
            className={cn(!s.included && "opacity-60")}
            title={
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-ink-500 tabular-nums">{i + 1}.</span> {s.heading}
                {s.must && <Required />}
                {s.edited && !s.custom && <Tag tone="outline">Edited</Tag>}
                {!s.included && <Tag tone="neutral">Left out</Tag>}
              </span>
            }
            action={
              !locked && (
                <div className="flex gap-1">
                  {s.custom ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        act(
                          {
                            type: "ot-report-extra",
                            id: s.key,
                            heading: s.heading,
                            body: s.body,
                            remove: true,
                          },
                          "Section removed",
                        )
                      }
                    >
                      <X className="size-3.5" aria-hidden="true" /> Remove
                    </Button>
                  ) : (
                    <>
                      {s.edited && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            act(
                              { type: "ot-report-section", key: s.key, reset: true },
                              "Section reset",
                            )
                          }
                        >
                          <RotateCcw className="size-3.5" aria-hidden="true" /> Reset
                        </Button>
                      )}
                      {!s.must && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            act(
                              { type: "ot-report-section", key: s.key, included: !s.included },
                              s.included ? "Section left out" : "Section included",
                            )
                          }
                        >
                          {s.included ? "Leave out" : "Include"}
                        </Button>
                      )}
                    </>
                  )}
                </div>
              )
            }
          >
            {s.key === "interpretation" ? (
              <p className="text-small whitespace-pre-line text-ink-900">
                {s.body || (
                  <button
                    type="button"
                    className="cursor-pointer font-semibold text-accent hover:underline"
                    onClick={() => go("findings", "fi-interp")}
                  >
                    Write it in Interpretation
                  </button>
                )}
              </p>
            ) : (
              <SaveText
                label={s.heading}
                rows={Math.min(10, Math.max(2, s.body.split("\n").length + 1))}
                value={s.body}
                disabled={locked}
                onSave={(t) =>
                  act(
                    s.custom
                      ? { type: "ot-report-extra", id: s.key, heading: s.heading, body: t }
                      : { type: "ot-report-section", key: s.key, body: t },
                    "Saved",
                  )
                }
                placeholder={s.table ? "Optional text above the table" : "Nothing yet"}
              />
            )}
            {s.table === "copm" && copm.length > 0 && (
              <div className="mt-3">
                <CopmTable rows={copm} />
              </div>
            )}
            {s.table === "answers" && answers.length + results.length > 0 && (
              <div className="mt-3">{answersTable}</div>
            )}
          </UCard>
        ))}

      {editing && !locked && (
        <UCard title="Add a section">
          <div className="grid gap-2">
            <input
              className={inputClass}
              aria-label="Section heading"
              placeholder="Heading"
              value={heading}
              onChange={(e) => setHeading(e.target.value)}
            />
            <textarea
              className={cn(inputClass, "h-auto min-h-20 py-2")}
              aria-label="Section text"
              placeholder="Text"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
          <div className="mt-2 flex justify-end">
            <Button
              size="sm"
              variant="soft"
              disabled={!heading.trim()}
              onClick={async () => {
                if (await act({ type: "ot-report-extra", heading, body }, "Section added")) {
                  setHeading("");
                  setBody("");
                }
              }}
            >
              <Plus className="size-3.5" aria-hidden="true" /> Add section
            </Button>
          </div>
        </UCard>
      )}

      {reopening && (
        <ReopenDialog
          signedBy={a.signed?.by ?? ""}
          signedAt={a.signed ? when(a.signed.at) : ""}
          onClose={() => setReopening(false)}
          onReopen={async (reason) => {
            if (await act({ type: "reopen", reason }, "Report reopened for editing")) {
              setReopening(false);
              setEditing(true);
            }
          }}
        />
      )}
    </div>
  );
}

/** Signing, in the right column: who signs, their registration, the confirmation and the button. */
export function SignCard() {
  const { a, f, act, patch, go } = useUnified();
  const blockers = reportBlockers(f);
  const esc = escalations(f);
  const [signing, setSigning] = useState(false);
  const role = sentence(practitioner[a.discipline as Discipline] ?? "Therapist");
  const body = a.registration?.body || "Ahpra";
  const box = "rounded-(--radius-field) border border-border px-3 py-2 text-small text-ink-900";
  return (
    <UCard id="rp-sign" title={a.signed ? "Signed" : "Sign the report"}>
      {a.signed ? (
        <div className="flex flex-col gap-3">
          <Signature name={a.signed.by} role={role} when={when(a.signed.at)} />
          {a.signed.registration && (
            <p className="text-small text-ink-700">
              {body} {a.signed.registration}
            </p>
          )}
          <p className={goodNote}>
            {a.canReopen
              ? "Need to change something? Edit report reopens every step; you sign the changed report again."
              : "Signed reports change only by amendment."}{" "}
            {f.nextStep === "Start treatment plan" && (
              <button
                type="button"
                className="cursor-pointer font-semibold text-accent hover:underline"
                onClick={() => go("plan")}
              >
                Go to the treatment plan
              </button>
            )}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div>
            <Lab>Signed by</Lab>
            <p className={box}>
              {a.clinician} · {role}
            </p>
            <Lab>{body} registration</Lab>
            <p className={box}>{a.registration?.number || "Registration not recorded"}</p>
          </div>
          {esc.length > 0 && (
            <div className={alertNote}>
              <p className="mb-2 font-semibold">
                Escalation flag: {esc.map((x) => x.text).join("; ")}
              </p>
              <Tick on={f.leadTold} onChange={(v) => patch({ leadTold: v })}>
                I have told the Clinical Lead (creates a task for them)
              </Tick>
            </div>
          )}
          {!f.nextStep && (
            <p className={note}>
              No next step chosen, so this signs as report only.{" "}
              <button
                type="button"
                className="cursor-pointer font-semibold text-accent hover:underline"
                onClick={() => go("findings", "fi-next")}
              >
                Choose the next step
              </button>
            </p>
          )}
          <Tick on={f.confirm} onChange={(v) => patch({ confirm: v })}>
            I confirm this report is accurate and reflects my clinical judgement.
          </Tick>
          <Button
            variant="primary"
            className="w-full"
            disabled={blockers.length > 0 || signing}
            onClick={async () => {
              setSigning(true);
              await act({ type: "sign" }, "Report signed");
              setSigning(false);
            }}
          >
            Sign and lock report
          </Button>
          <p className="text-caption text-ink-500">
            {blockers.length > 0
              ? `Still needed: ${blockers.map((x) => x.label.toLowerCase()).join(", ")}.`
              : `After signing, the report is locked and kept on the record${f.nextStep === "Start treatment plan" ? ", and the treatment plan opens" : ""}.`}
          </p>
        </div>
      )}
    </UCard>
  );
}

function ResultsTable({ rows }: { rows: ReturnType<typeof itemRows> }) {
  return (
    <div className="mb-3 overflow-x-auto border border-border">
      <table className="w-full text-small">
        <thead className="bg-sunken">
          <tr>
            {["Area · activity", "Help needed", "Measure", "How we know"].map((h) => (
              <th key={h} scope="col" className={cn(th, "text-left")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border">
              <th scope="row" className={cn(td, "text-left font-normal")}>
                {r.activity}
              </th>
              <td className={td}>{r.help}</td>
              <td className={td}>{r.measure}</td>
              <td className={td}>{r.how}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ remarks */

export function RemarksTab() {
  const { f, patch, act, locked } = useUnified();
  const [text, setText] = useState("");
  return (
    <div className="flex flex-col gap-4">
      <UCard id="rm-final" title="Final remarks" sub="Printed at the end of the report.">
        <SaveText
          label="Final remarks"
          rows={5}
          value={f.remarks}
          disabled={locked}
          onSave={(t) => patch({ remarks: t })}
        />
      </UCard>
      <UCard
        title="Comments"
        sub="Notes for the record. Add one to the report when it should print."
      >
        {f.comments.length > 0 ? (
          <ul className="mb-3 flex flex-col gap-2">
            {f.comments.map((c) => (
              <li key={c.id} className="rounded-control border border-border p-3">
                <p className="text-small whitespace-pre-line text-ink-900">{c.text}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-caption text-ink-500">
                    {c.by} · {when(c.at)}
                  </span>
                  <span className="flex items-center gap-1">
                    {c.inReport && <Tag tone="outline">In report</Tag>}
                    {!locked && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => act({ type: "ot-comment", op: "toggle", id: c.id }, "Saved")}
                      >
                        {c.inReport ? "Take out of report" : "Add to report"}
                      </Button>
                    )}
                    {(!locked || !c.inReport) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Delete comment"
                        onClick={() =>
                          act({ type: "ot-comment", op: "delete", id: c.id }, "Comment deleted")
                        }
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-3 text-small text-ink-500">No comments yet.</p>
        )}
        <textarea
          className={cn(inputClass, "h-auto min-h-20 py-2")}
          aria-label="New comment"
          placeholder="Write a comment"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="mt-2 flex justify-end">
          <Button
            size="sm"
            variant="soft"
            disabled={!text.trim()}
            onClick={async () => {
              if (await act({ type: "ot-comment", op: "add", text }, "Comment added")) setText("");
            }}
          >
            Add comment
          </Button>
        </div>
      </UCard>
    </div>
  );
}

/** Reopening a signed report keeps the signed version on record and opens every step again. */
function ReopenDialog({
  signedBy,
  signedAt,
  onClose,
  onReopen,
}: {
  signedBy: string;
  signedAt: string;
  onClose: () => void;
  onReopen: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = reason.trim().length >= 5;
  return (
    <Dialog
      title="Edit the signed report"
      description={`Signed by ${signedBy} ${signedAt}.`}
      size="sm"
      onRequestClose={onClose}
      footer={
        <>
          <Button variant="soft" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!ready || busy}
            onClick={async () => {
              setBusy(true);
              await onReopen(reason.trim());
              setBusy(false);
            }}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            {busy ? "Opening…" : "Open for editing"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ul className="flex flex-col gap-2 text-small text-ink-700">
          <li className="flex gap-2">
            <RotateCcw className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            Every step opens again: Assess, report sections and the next step.
          </li>
          <li className="flex gap-2">
            <FileText className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            The signed version stays on record and the report shows an amendment note.
          </li>
          <li className="flex gap-2">
            <Pencil className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            When you finish, sign the changed report again.
          </li>
        </ul>
        <label className="flex flex-col gap-1.5">
          <span className="text-small font-semibold text-ink-900">Reason for the change</span>
          <textarea
            className={cn(inputClass, "min-h-24")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="For example: parent shared new school information"
            autoFocus
          />
          <span className="text-caption text-ink-500">
            Saved with the report&apos;s history. At least 5 characters.
          </span>
        </label>
      </div>
    </Dialog>
  );
}
