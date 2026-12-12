"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import type { AssessDto, instruments } from "@/lib/live/assess";
import {
  helpLevels,
  observedActivities,
  observedHow,
  observedWhere,
  supportsUsed,
} from "@/lib/live/ot-flow";
import { Row } from "./assess-step";
import { Chip, Lab, Pills } from "./bits";
import { useUnified } from "./context";
import { OBSERVED, SCORES } from "./flat-questions";

type Observation = AssessDto["observations"][number];

const performanceFor: Record<string, Observation["performance"]> = {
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

type Draft = { help: string; where: string; how: string; supports: string[]; text: string };
const blank: Draft = { help: "", where: "", how: "", supports: [], text: "" };

/** Each activity the therapist may watch, as a row with the fields that describe what they saw. */
export function ObservedRows() {
  const { a, f, act, locked, spot, setSpot } = useUnified();
  // Kept per activity, so opening another row doesn't throw away what was chosen in this one.
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState(false);
  const seen = a.observations.filter((o) => o.accepted);
  const listed: readonly string[] = observedActivities;
  const items = [...listed, ...new Set(seen.map((o) => o.item).filter((x) => !listed.includes(x)))];

  const save = async (activity: string, d: Draft) => {
    const src = sourceFor[d.how] ?? { source: "Other", quality: "Observed" };
    const remote = f.visitType === "Telehealth" || d.how === "Observed via video";
    const notes = [
      remote && src.source === "Direct observation" ? "Observed via video." : "",
      `Level: ${d.help.toLowerCase()}.`,
      d.where ? `${d.where}.` : "",
      d.supports.length ? `Uses ${d.supports.join(", ").toLowerCase()}.` : "",
      d.text.trim(),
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
        performance: performanceFor[d.help] ?? "Supervision",
        context: remote ? "Telehealth" : d.where === "Clinic" ? "Other" : "Home",
        frequency: "Unknown",
        result: ["Independent", "Set-up"].includes(d.help)
          ? "Completed safely"
          : "Completed with difficulty",
        quality: src.quality,
        notes,
        reason: "",
      },
      "Observation added",
    );
    setBusy(false);
    if (ok) setDrafts((x) => ({ ...x, [activity]: blank }));
  };

  return items.map((activity) => {
    const mine = seen.filter((o) => o.item === activity);
    const d = drafts[activity] ?? blank;
    const set = (p: Partial<Draft>) => setDrafts((x) => ({ ...x, [activity]: { ...d, ...p } }));
    const open = spot.row === activity;
    const started = Boolean(d.help || d.where || d.how || d.supports.length || d.text.trim());
    return (
      <Row
        key={activity}
        id={`ob-${activity.replace(/\W/g, "")}`}
        title={activity}
        open={open}
        onToggle={() => setSpot({ area: OBSERVED, row: open ? "" : activity })}
        summary={mine.map((o) => o.performance).join(" · ")}
        status={
          started ? (
            <Chip tone="watch">Not added yet</Chip>
          ) : (
            !mine.length && <Chip>Not recorded</Chip>
          )
        }
      >
        {mine.length > 0 && (
          <ul className="mb-4 flex flex-col gap-1.5">
            {mine.map((o) => (
              <li
                key={o.id}
                className="flex items-start justify-between gap-3 rounded-control bg-sunken px-3 py-2 text-small"
              >
                <span>
                  <span className="font-semibold text-ink-900">{o.performance}</span>
                  {o.notes && <span className="block text-caption text-ink-500">{o.notes}</span>}
                </span>
                {!locked && (
                  <button
                    type="button"
                    aria-label={`Remove ${o.item}`}
                    className="cursor-pointer rounded-control p-1 text-ink-500 hover:bg-surface hover:text-over"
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
        {locked ? (
          !mine.length && <p className="text-small text-ink-500">Nothing was recorded.</p>
        ) : (
          <>
            <Lab>Help needed</Lab>
            <Pills
              label="Help needed"
              options={helpLevels}
              value={d.help}
              onChange={(v) => set({ help: [v].flat()[0] ?? "" })}
            />
            <Lab>How you know</Lab>
            <Pills
              label="How you know"
              options={observedHow}
              value={d.how}
              onChange={(v) => set({ how: [v].flat()[0] ?? "" })}
            />
            <Lab aside="optional">Where</Lab>
            <Pills
              label="Where"
              options={observedWhere}
              value={d.where}
              onChange={(v) => set({ where: [v].flat()[0] ?? "" })}
            />
            <Lab aside="optional">Supports used</Lab>
            <Pills
              multi
              tick={false}
              label="Supports used"
              options={supportsUsed}
              value={d.supports}
              onChange={(v) => set({ supports: [v].flat() })}
            />
            <Lab aside="optional">Note</Lab>
            <input
              className={inputClass}
              aria-label="Observation note"
              value={d.text}
              onChange={(e) => set({ text: e.target.value })}
              placeholder="What you saw, in a sentence"
            />
            <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
              {!(d.help && d.how) && (
                <span className="text-caption text-ink-500">
                  Choose the help needed and how you know, then add it.
                </span>
              )}
              <Button
                variant="primary"
                size="sm"
                disabled={!d.help || !d.how || busy}
                onClick={() => save(activity, d)}
              >
                <Plus className="size-3.5" aria-hidden="true" /> Add observation
              </Button>
            </div>
          </>
        )}
      </Row>
    );
  });
}

type Tool = (typeof instruments)[number];

/** Each standardised tool as a row: the score the therapist worked out, and a note. */
export function ScoreRows({ tools }: { tools: readonly Tool[] }) {
  const { a, act, locked, spot, setSpot } = useUnified();
  const [drafts, setDrafts] = useState<Record<string, { score: string; notes: string }>>({});
  const names = tools.map((t) => t.name);
  const other = [...new Set(a.scores.map((s) => s.instrument).filter((x) => !names.includes(x)))];
  return [...names, ...other].map((name) => {
    const tool = tools.find((t) => t.name === name);
    const mine = a.scores.filter((s) => s.instrument === name);
    const d = drafts[name] ?? { score: "", notes: "" };
    const set = (p: Partial<typeof d>) => setDrafts((x) => ({ ...x, [name]: { ...d, ...p } }));
    const open = spot.row === name;
    return (
      <Row
        key={name}
        id={`sc-${name.replace(/\W/g, "")}`}
        title={name}
        open={open}
        onToggle={() => setSpot({ area: SCORES, row: open ? "" : name })}
        summary={mine.map((s) => s.score).join(" · ")}
        status={
          d.score || d.notes ? (
            <Chip tone="watch">Not added yet</Chip>
          ) : (
            !mine.length && <Chip>Not recorded</Chip>
          )
        }
      >
        {mine.length > 0 && (
          <ul className="mb-4 flex flex-col gap-1.5">
            {mine.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-baseline gap-2 rounded-control bg-sunken px-3 py-2 text-small"
              >
                <span className="font-semibold text-ink-900 tabular-nums">{s.score}</span>
                {s.notes && <span className="text-ink-500">{s.notes}</span>}
              </li>
            ))}
          </ul>
        )}
        {!locked && tool && (
          <>
            <Lab>Measure</Lab>
            <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
              <input
                className={inputClass}
                aria-label={`${name} score`}
                placeholder={tool.scale || "Score"}
                value={d.score}
                onChange={(e) => set({ score: e.target.value })}
              />
              <input
                className={inputClass}
                aria-label="Score note"
                placeholder="Note (optional)"
                value={d.notes}
                onChange={(e) => set({ notes: e.target.value })}
              />
              <Button
                variant="primary"
                disabled={!d.score.trim()}
                onClick={async () => {
                  const ok = await act(
                    {
                      type: "score",
                      instrument: tool.id,
                      version: tool.edition,
                      score: d.score.trim(),
                      domain: "",
                      notes: d.notes.trim(),
                    },
                    "Score added",
                  );
                  if (ok) setDrafts((x) => ({ ...x, [name]: { score: "", notes: "" } }));
                }}
              >
                Add score
              </Button>
            </div>
          </>
        )}
      </Row>
    );
  });
}
