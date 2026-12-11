"use client";

import { ExternalLink, FileText, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { RuleMark, Signature } from "@/components/ai/provenance";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DateInput } from "@/components/ui/date-picker";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { instruments, templates, type AssessDto } from "@/lib/live/assess";
import { cn } from "@/lib/cn";
import {
  activeSections,
  actionOwners,
  answerRows,
  escalations,
  helpLevels,
  limitOptions,
  nextSteps,
  observedActivities,
  observedHow,
  observedWhere,
  phrases,
  ratedCopm,
  reportBlockers,
  reportOptional,
  reportSections,
  ruleResults,
  sectionName,
  strengthOptions,
  supportsUsed,
} from "@/lib/live/ot-flow";
import { otContext } from "@/lib/live/ot-report";
import { dayOnly, when } from "../ops-bits";
import { th, td } from "../funding-bits";
import {
  AddPill,
  CheckList,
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

const performanceFor: Record<string, AssessDto["observations"][number]["performance"]> = {
  Independent: "Independent",
  "Set-up": "Modified independent",
  Supervision: "Supervision",
  Prompting: "Verbal prompting",
  "Min physical": "Partial physical assistance",
  "Mod physical": "Partial physical assistance",
  "Max physical": "Full assistance / dependent",
  Dependent: "Full assistance / dependent",
};
const sourceFor: Record<string, { source: string; quality: string }> = {
  Observed: { source: "Direct observation", quality: "Observed" },
  "Observed via video": { source: "Direct observation", quality: "Observed" },
  "Patient report": { source: "Participant report", quality: "Self-reported" },
  "Carer report": { source: "Guardian/carer report", quality: "Proxy-reported" },
  "Existing record": { source: "Prior document", quality: "Documented historical" },
};

function ObservedForm() {
  const { a, f, act, locked } = useUnified();
  const [activity, setActivity] = useState("");
  const [help, setHelp] = useState("");
  const [where, setWhere] = useState("");
  const [how, setHow] = useState("");
  const [supports, setSupports] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  if (locked) return null;
  const ready = activity && help && how;
  const save = async () => {
    const src = sourceFor[how] ?? { source: "Other", quality: "Observed" };
    const remote = f.visitType === "Telehealth" || how === "Observed via video";
    const notes = [
      remote && src.source === "Direct observation" ? "Observed via video." : "",
      `Level: ${help.toLowerCase()}.`,
      where ? `${where}.` : "",
      supports.length ? `Uses ${supports.join(", ").toLowerCase()}.` : "",
      text.trim(),
    ]
      .filter(Boolean)
      .join(" ");
    setBusy(true);
    const ok = await act(
      {
        type: "observe",
        domain: a.domains[0]?.key ?? "observed",
        item: activity,
        source: src.source,
        performance: performanceFor[help] ?? "Supervision",
        context: remote ? "Telehealth" : where === "Clinic" ? "Other" : "Home",
        frequency: "Unknown",
        result: ["Independent", "Set-up"].includes(help)
          ? "Completed safely"
          : "Completed with difficulty",
        quality: src.quality,
        notes,
        reason: "",
      },
      "Observation added",
    );
    setBusy(false);
    if (ok) {
      setActivity("");
      setHelp("");
      setWhere("");
      setHow("");
      setSupports([]);
      setText("");
    }
  };
  return (
    <div className="rounded-card border border-dashed border-border-strong p-4">
      <Lab>Activity</Lab>
      <Pills
        label="Activity"
        options={observedActivities}
        value={activity}
        onChange={(v) => setActivity(v as string)}
      />
      <Lab>Level of help</Lab>
      <Pills
        label="Level of help"
        options={helpLevels}
        value={help}
        onChange={(v) => setHelp(v as string)}
      />
      <Lab>Where</Lab>
      <Pills
        label="Where"
        options={observedWhere}
        value={where}
        onChange={(v) => setWhere(v as string)}
      />
      <Lab>How you know</Lab>
      <Pills
        label="How you know"
        options={observedHow}
        value={how}
        onChange={(v) => setHow(v as string)}
      />
      <Lab aside="optional">Supports used</Lab>
      <Pills
        multi
        label="Supports used"
        options={supportsUsed}
        value={supports}
        onChange={(v) => setSupports(v as string[])}
      />
      <Lab aside="optional">Note</Lab>
      <input
        className={inputClass}
        aria-label="Observation note"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="What you saw, in a sentence"
      />
      <div className="mt-3 flex justify-end">
        <Button size="sm" disabled={!ready || busy} onClick={save}>
          <Plus className="size-3.5" aria-hidden="true" /> Add observation
        </Button>
      </div>
    </div>
  );
}

function ToolsCard() {
  const { a, act, locked } = useUnified();
  const ids = templates.find((t) => t.id === a.templateId)?.instruments ?? [];
  const list = instruments.filter((i) => ids.includes(i.id) && !["copm", "gas"].includes(i.id));
  const [tool, setTool] = useState("");
  const [score, setScore] = useState("");
  const [notes, setNotes] = useState("");
  const chosen = list.find((i) => i.name === tool);
  return (
    <UCard
      id="fi-tools"
      title="Standardised assessments"
      sub="Enter the score you calculated. The platform doesn't interpret scores or apply cut-offs."
    >
      {a.scores.length > 0 && (
        <ul className="mb-3 flex flex-col gap-1.5">
          {a.scores.map((s) => (
            <li key={s.id} className="flex flex-wrap items-baseline gap-2 text-small">
              <span className="font-semibold text-ink-900">{s.instrument}</span>
              <span className="text-ink-900 tabular-nums">{s.score}</span>
              {s.notes && <span className="text-ink-500">{s.notes}</span>}
            </li>
          ))}
        </ul>
      )}
      {!locked && (
        <>
          <Pills
            label="Instrument"
            options={list.map((i) => i.name)}
            value={tool}
            onChange={(v) => setTool(v as string)}
          />
          {chosen && (
            <div className="mt-3 grid gap-2 md:grid-cols-[160px_1fr_auto]">
              <input
                className={inputClass}
                aria-label={`${chosen.name} score`}
                placeholder={chosen.scale || "Score"}
                value={score}
                onChange={(e) => setScore(e.target.value)}
              />
              <input
                className={inputClass}
                aria-label="Score note"
                placeholder="Note (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <Button
                size="sm"
                disabled={!score.trim()}
                onClick={async () => {
                  const ok = await act(
                    {
                      type: "score",
                      instrument: chosen.id,
                      version: chosen.edition,
                      score: score.trim(),
                      domain: "",
                      notes: notes.trim(),
                    },
                    "Score added",
                  );
                  if (ok) {
                    setTool("");
                    setScore("");
                    setNotes("");
                  }
                }}
              >
                Add score
              </Button>
            </div>
          )}
        </>
      )}
    </UCard>
  );
}

export function FindingsTab() {
  const { a, f, patch, act, locked } = useUnified();
  const { flags, recs } = ruleResults(f);
  const copm = ratedCopm(f);
  const observed = a.observations.filter((o) => o.accepted);
  return (
    <div className="flex flex-col gap-4">
      <UCard
        title={
          <span className="flex items-center gap-2">
            Flags and suggested recommendations <RuleMark />
          </span>
        }
        sub="Worked out from your answers by rules. Suggestions only: agree the ones that fit."
      >
        {flags.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {flags.map((x) => (
              <Tag key={x.text} tone={x.text.startsWith("Escalate") ? "over" : "watch"}>
                {x.text}
              </Tag>
            ))}
          </div>
        )}
        {recs.length ? (
          <ul className="flex flex-col gap-2">
            {recs.map((r) => {
              const on = f.recsAgreed.includes(r.text);
              return (
                <li
                  key={r.text}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border p-3"
                >
                  <div className="min-w-0">
                    <p className="text-small text-ink-900">{r.text}</p>
                    <p className="text-caption text-ink-500">From: {r.from.join("; ")}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={on ? "primary" : "secondary"}
                    disabled={locked}
                    aria-pressed={on}
                    onClick={() =>
                      patch({
                        recsAgreed: on
                          ? f.recsAgreed.filter((x) => x !== r.text)
                          : [...f.recsAgreed, r.text],
                      })
                    }
                  >
                    {on ? "Agreed" : "Agree"}
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-small text-ink-500">No suggestions from the answers yet.</p>
        )}
      </UCard>

      {copm.length > 0 && (
        <UCard title="COPM priorities" sub="Rated by the patient, most important first.">
          <CopmTable rows={copm} />
        </UCard>
      )}

      <UCard id="fi-observed" title="Observed activities" sub="What you saw the patient do.">
        {observed.length > 0 && (
          <ul className="mb-3 flex flex-col gap-1.5">
            {observed.map((o) => (
              <li
                key={o.id}
                className="flex items-start justify-between gap-3 rounded-control border border-border px-3 py-2 text-small"
              >
                <span>
                  <span className="font-semibold text-ink-900">{o.item}</span>
                  <span className="text-ink-700"> · {o.performance}</span>
                  {o.notes && <span className="block text-caption text-ink-500">{o.notes}</span>}
                </span>
                {!locked && (
                  <button
                    type="button"
                    aria-label={`Remove ${o.item}`}
                    className="cursor-pointer rounded-control p-1 text-ink-500 hover:bg-sunken hover:text-over"
                    onClick={() =>
                      act({ type: "ot-observation-remove", id: o.id }, "Observation removed")
                    }
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <ObservedForm />
      </UCard>

      <ToolsCard />

      <UCard
        id="fi-interp"
        title={
          <>
            Clinical interpretation
            <Required />
          </>
        }
        sub="In your own words. AI never writes this."
      >
        <SaveText
          label="Clinical interpretation"
          rows={6}
          value={f.interpretation}
          disabled={locked}
          onSave={(t) => patch({ interpretation: t })}
          placeholder="What the findings mean for this patient's daily life"
        />
        {!locked && (
          <div className="mt-2 flex flex-wrap gap-2">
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
        )}
        <Lab>Strengths</Lab>
        <Pills
          multi
          label="Strengths"
          options={strengthOptions}
          value={f.strengths}
          disabled={locked}
          onChange={(v) => patch({ strengths: v as string[] })}
        />
        <Lab>Limitations of this assessment</Lab>
        <Pills
          multi
          label="Limitations"
          options={[...limitOptions, "None"]}
          value={f.limits}
          disabled={locked}
          onChange={(v) => patch({ limits: v as string[] })}
        />
      </UCard>

      <UCard id="fi-next" title="Agreed next step">
        <Pills
          label="Next step"
          options={nextSteps}
          value={f.nextStep}
          disabled={locked}
          onChange={(v) => patch({ nextStep: v as string })}
        />
        {f.nextStep && f.nextStep !== "No follow-up planned" && (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div>
              <Lab>Who</Lab>
              <Pills
                label="Who"
                options={actionOwners}
                value={f.nextOwner}
                disabled={locked}
                onChange={(v) => patch({ nextOwner: v as string })}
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
          <p className={cn(note, "mt-3")}>
            Signing the report starts a draft treatment plan in the Treatment plan tab.
          </p>
        )}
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
  const blockers = reportBlockers(f);
  const optional = reportOptional(f, a.observations.filter((o) => o.accepted).length);
  const esc = escalations(f);
  const [heading, setHeading] = useState("");
  const [body, setBody] = useState("");
  const [signing, setSigning] = useState(false);
  // The finished document shows first; the section fields open with Edit report.
  const [editing, setEditing] = useState(false);
  const [reopening, setReopening] = useState(false);
  const pdf = `/api/care/assessments/${a.id}/pdf`;
  const answersTable = answers.map((x) => (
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
  const tables: Partial<Record<string, ReactNode>> = {};
  for (const s of list) {
    if (s.table === "copm" && copm.length) tables[s.key] = <CopmTable rows={copm} />;
    if (s.table === "answers" && answers.length) tables[s.key] = answersTable;
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-small text-ink-700">
          {editing
            ? "Edit any section, leave out what doesn't apply, or add your own. Changes show in the report straight away."
            : "Your report, built from your answers. Red text shows what is still to write."}
        </p>
        <div className="flex flex-wrap gap-2">
          {a.signed && a.canReopen && (
            <Button size="sm" variant="primary" onClick={() => setReopening(true)}>
              <Pencil className="size-3.5" aria-hidden="true" /> Edit report
            </Button>
          )}
          {!locked && (
            <Button
              size="sm"
              variant={editing ? "secondary" : "primary"}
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
          <ButtonLink size="sm" variant="secondary" href={pdf} target="_blank" rel="noopener">
            <FileText className="size-3.5" aria-hidden="true" />
            {a.signed ? "Open PDF" : "Preview PDF"}
            <ExternalLink className="size-3" aria-hidden="true" />
          </ButtonLink>
        </div>
      </div>
      {!editing && <ReportDocument a={a} sections={list} tables={tables} progress={progress} />}
      {editing &&
        list.map((s, i) => (
          <UCard
            key={s.key}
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
                    Write it in Findings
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
            {s.table === "answers" && answers.length > 0 && (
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
              variant="secondary"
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
      <UCard id="rp-sign" title={a.signed ? "Signed" : "Sign the report"}>
        {a.signed ? (
          <div className="flex flex-col gap-3">
            <Signature
              name={a.signed.by}
              role={sentence(practitioner[a.discipline as Discipline] ?? "Therapist")}
              when={when(a.signed.at)}
            />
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
            <Tick on={f.confirm} onChange={(v) => patch({ confirm: v })}>
              I confirm this report is accurate and reflects my clinical judgement.
            </Tick>
            {blockers.length > 0 && (
              <div>
                <p className="mb-1.5 text-caption font-semibold text-ink-700">Needed to sign</p>
                <CheckList items={blockers} onGo={(t, x) => go(t as Parameters<typeof go>[0], x)} />
              </div>
            )}
            {optional.length > 0 && (
              <details>
                <summary className="cursor-pointer text-caption font-semibold text-ink-700">
                  Not done yet, optional ({optional.length})
                </summary>
                <div className="mt-1.5">
                  <CheckList
                    muted
                    items={optional}
                    onGo={(t, x) => go(t as Parameters<typeof go>[0], x)}
                  />
                </div>
              </details>
            )}
            <div className="flex items-center justify-end gap-3">
              {blockers.length > 0 && (
                <span className="text-caption text-ink-500">Finish the items above to sign.</span>
              )}
              <Button
                disabled={blockers.length > 0 || signing}
                onClick={async () => {
                  setSigning(true);
                  await act({ type: "sign" }, "Report signed");
                  setSigning(false);
                }}
              >
                Sign report
              </Button>
            </div>
          </div>
        )}
      </UCard>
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
            variant="secondary"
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
          <Button onClick={onClose}>Cancel</Button>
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
