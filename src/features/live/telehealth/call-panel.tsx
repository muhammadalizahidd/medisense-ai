"use client";

import { CircleCheck, CircleDashed, ClipboardCheck, ListPlus, Mic, Square } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import type { CallDetailDto } from "@/lib/live/telehealth-call";
import { checkKeys, checkLabel, clipLength, type CheckKey } from "@/lib/live/telehealth-hub";
import { timeOfDay } from "@/lib/live/time";
import { useDictation } from "../../case-notes/use-dictation";
import { card, firstName } from "./parts";

export type HubAct = (body: Record<string, unknown>) => Promise<boolean>;

const tabs = ["Check-in", "Goals", "Done", "Notes"] as const;
type PanelTab = (typeof tabs)[number];

const pill = (on: boolean) =>
  cn(
    "cursor-pointer rounded-full border px-3 py-1.5 text-small font-semibold",
    on
      ? "border-accent-fill bg-accent-fill text-on-accent"
      : "border-border bg-surface text-ink-900 hover:bg-sunken",
  );

const defaultCheck = (key: CheckKey, d: CallDetailDto): string =>
  ({
    identity: "confirmed",
    location: `home · ${d.row.suburb}`,
    room: [firstName(d.row.patient), d.row.companion].filter(Boolean).join(" · "),
    consent: "said yes",
    emergency: d.contact ? `${d.contact.name} · 000` : "000 · plan agreed",
  })[key];

/** The five checks, each ticked with what was said and the time. */
export function Checks({ d, act, disabled }: { d: CallDetailDto; act: HubAct; disabled: boolean }) {
  const [values, setValues] = useState<Partial<Record<CheckKey, string>>>({});
  const done = d.row.checks.filter((c) => c.at).length;
  return (
    <section aria-label="Telehealth checks" className={cn(card, "p-5")}>
      <h2 className="mb-2 flex items-center gap-2 text-section font-semibold text-ink-900">
        <ClipboardCheck className="size-4.5" aria-hidden="true" />
        Telehealth checks
        <span className="ml-auto rounded-full bg-healthy-bg px-2.5 py-0.5 text-caption font-semibold text-healthy">
          {done} of {checkKeys.length}
        </span>
      </h2>
      <ul className="flex flex-col divide-y divide-border">
        {checkKeys.map((key) => {
          const c = d.row.checks.find((x) => x.key === key);
          const value = values[key] ?? defaultCheck(key, d);
          return (
            <li key={key} className="py-2 text-small">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={Boolean(c?.at)}
                  aria-label={checkLabel[key]}
                  disabled={disabled}
                  onClick={() => void act({ action: "check", key, done: !c?.at, value })}
                  className="cursor-pointer disabled:cursor-not-allowed"
                >
                  {c?.at ? (
                    <CircleCheck className="size-5 text-healthy" aria-hidden="true" />
                  ) : (
                    <CircleDashed className="size-5 text-ink-500" aria-hidden="true" />
                  )}
                </button>
                <span className="text-ink-900">{checkLabel[key]}</span>
                <span className="ml-auto text-caption text-ink-500">
                  {c?.at ? `${c.value} · ${timeOfDay(c.at)}` : ""}
                </span>
              </div>
              {!c?.at && !disabled && (
                <input
                  value={value}
                  maxLength={120}
                  aria-label={`${checkLabel[key]}: answer`}
                  onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                  className={cn(inputClass, "mt-1 h-8 w-full pl-7 text-caption")}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function QuickNotes({ d, act }: { d: CallDetailDto; act: HubAct }) {
  const [draft, setDraft] = useState("");
  const started = useRef(0);
  const [spoken, setSpoken] = useState(0);
  const dictation = useDictation((text) => setDraft((v) => `${v} ${text}`.trim()));
  const toggle = () => {
    if (dictation.listening) {
      dictation.stop();
      setSpoken((s) => s + Math.round((Date.now() - started.current) / 1000));
    } else {
      started.current = Date.now();
      dictation.start();
    }
  };
  return (
    <div>
      <h3 className="mb-2 label-caps text-ink-500">Quick notes · dictated</h3>
      <ul className="mb-2 flex flex-col gap-2">
        {d.quickNotes.map((n) => (
          <li
            key={n.id}
            className="rounded-card border border-dashed border-border-strong bg-sunken p-3 text-small text-ink-900"
          >
            “{n.text}”
            <span className="mt-1 block text-caption text-ink-500">
              {n.seconds > 0 ? `${clipLength(n.seconds)} · transcript only` : "typed"} · goes to the
              note
            </span>
          </li>
        ))}
      </ul>
      {/* It has its own Dictate, so the page-wide writing tools stay off it. */}
      <textarea
        data-no-assist
        rows={2}
        value={dictation.interim ? `${draft} ${dictation.interim}` : draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={dictation.supported ? "Dictate or type a note" : "Type a note"}
        aria-label="Quick note"
        maxLength={1000}
        className={cn(inputClass, "h-auto w-full py-2")}
      />
      {dictation.error && (
        <p role="alert" className="text-caption text-over">
          {dictation.error}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {dictation.supported && (
          <Button size="sm" variant={dictation.listening ? "danger" : "primary"} onClick={toggle}>
            {dictation.listening ? (
              <Square className="size-4" aria-hidden="true" />
            ) : (
              <Mic className="size-4" aria-hidden="true" />
            )}
            {dictation.listening ? "Stop" : "Dictate"}
          </Button>
        )}
        <Button
          size="sm"
          disabled={!draft.trim() || dictation.listening}
          onClick={async () => {
            if (await act({ action: "quick-note", text: draft, seconds: spoken })) {
              setDraft("");
              setSpoken(0);
            }
          }}
        >
          Save note
        </Button>
      </div>
    </div>
  );
}

function FollowUpAdd({ act }: { act: HubAct }) {
  const [title, setTitle] = useState("");
  return (
    <div className="flex flex-wrap gap-2">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Task, due in 3 days"
        aria-label="New task"
        maxLength={160}
        className={cn(inputClass, "min-w-40 flex-1")}
      />
      <Button
        size="sm"
        disabled={title.trim().length < 3}
        onClick={async () => {
          if (await act({ action: "follow-up", title })) setTitle("");
        }}
      >
        <ListPlus className="size-4" aria-hidden="true" />
        Task
      </Button>
    </div>
  );
}

export function CallPanel({ d, act }: { d: CallDetailDto; act: HubAct }) {
  const [tab, setTab] = useState<PanelTab>("Goals");
  const [other, setOther] = useState("");
  const [chat, setChat] = useState("");
  const activities = [...new Set([...d.activityOptions, ...d.activities])];
  return (
    <section aria-label="During the call" className={cn(card, "overflow-hidden")}>
      <div role="tablist" className="flex border-b border-border">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              "flex-1 cursor-pointer py-3 text-small font-bold",
              tab === t
                ? "text-accent shadow-[inset_0_-3px_0_var(--color-accent-fill)]"
                : "text-ink-500 hover:text-ink-900",
            )}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-4 p-4">
        {tab === "Check-in" && (
          <>
            <p className="text-small text-ink-700">
              Ask these in the first minute, then tick each in the checks below.
            </p>
            <div>
              <h3 className="mb-2 label-caps text-ink-500">Recording consent</h3>
              <p className="mb-2 text-small text-ink-900">
                {d.row.consent === "given"
                  ? `${d.row.consentBy} agreed to short clips.`
                  : d.row.consent === "refused"
                    ? `${d.row.consentBy} did not agree. Clips are blocked.`
                    : "Not asked yet. Clips are blocked until they agree."}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-pressed={d.row.consent === "given"}
                  onClick={() =>
                    void act({ action: "consent", given: true, how: "during the call" })
                  }
                  className={pill(d.row.consent === "given")}
                >
                  They agreed
                </button>
                <button
                  type="button"
                  aria-pressed={d.row.consent === "refused"}
                  onClick={() =>
                    void act({ action: "consent", given: false, how: "during the call" })
                  }
                  className={pill(d.row.consent === "refused")}
                >
                  Refused or withdrawn
                </button>
              </div>
            </div>
          </>
        )}

        {tab === "Goals" && (
          <>
            {d.goals.length === 0 && (
              <p className="text-small text-ink-500">
                No active plan goals. Record what happened under activities and quick notes.
              </p>
            )}
            {d.goals.map((g) => (
              <div key={g.id} className="rounded-card border border-border p-3">
                <p className="flex items-start gap-2 text-small font-bold text-ink-900">
                  <span className="rounded-tag bg-accent-fill px-1.5 text-caption text-on-accent">
                    {g.code}
                  </span>
                  {g.title}
                </p>
                <p className="mt-1 text-caption text-ink-500">
                  Baseline {g.baseline}
                  {g.last && ` · last ${g.last}`} · target {g.target}
                </p>
                <div
                  role="radiogroup"
                  aria-label={`Today for ${g.title}`}
                  className="mt-2 flex flex-wrap items-center gap-1.5"
                >
                  <span className="text-caption text-ink-500">Today</span>
                  {(g.max === null
                    ? g.options
                    : Array.from({ length: g.max + 1 }, (_, i) => String(i))
                  ).map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={g.value === v}
                      onClick={() =>
                        void act({ action: "goal", goalId: g.id, value: g.value === v ? "" : v })
                      }
                      className={cn(pill(g.value === v), "min-w-9 px-2.5")}
                    >
                      {v}
                    </button>
                  ))}
                  {g.max !== null && (
                    <span className="text-caption text-ink-500">
                      of {g.max} {g.unit}
                    </span>
                  )}
                </div>
              </div>
            ))}
            <div>
              <h3 className="mb-2 label-caps text-ink-500">Activities</h3>
              <div className="flex flex-wrap gap-1.5">
                {activities.map((name) => {
                  const on = d.activities.includes(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={on}
                      onClick={() => void act({ action: "activity", name, on: !on })}
                      className={pill(on)}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  value={other}
                  onChange={(e) => setOther(e.target.value)}
                  placeholder="Other activity"
                  aria-label="Other activity"
                  maxLength={80}
                  className={cn(inputClass, "h-8 min-w-0 flex-1")}
                />
                <Button
                  size="sm"
                  disabled={other.trim().length < 2}
                  onClick={async () => {
                    if (await act({ action: "activity", name: other, on: true })) setOther("");
                  }}
                >
                  + Other
                </Button>
              </div>
            </div>
            <QuickNotes d={d} act={act} />
            <FollowUpAdd act={act} />
          </>
        )}

        {tab === "Done" && (
          <>
            <Summary title="Goal results">
              {d.goals
                .filter((g) => g.value)
                .map((g) => (
                  <li key={g.id}>
                    {g.code} · {g.title}: {g.value}
                    {g.max !== null && ` of ${g.max}`}
                  </li>
                ))}
            </Summary>
            <Summary title="Activities">
              {d.activities.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </Summary>
            <Summary title="Shared">
              {d.shared.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </Summary>
            <Summary title="Tasks">
              {d.row.followUps.map((f) => (
                <li key={f.title}>{f.title}</li>
              ))}
            </Summary>
            <FollowUpAdd act={act} />
          </>
        )}

        {tab === "Notes" && (
          <>
            <QuickNotes d={d} act={act} />
            <div>
              <h3 className="mb-2 label-caps text-ink-500">Chat in this visit</h3>
              <ul className="mb-2 flex max-h-40 flex-col gap-1 overflow-y-auto text-small">
                {d.chat.map((m) => (
                  <li key={m.at}>
                    <strong>{firstName(m.by)}:</strong> {m.text}
                  </li>
                ))}
              </ul>
              <form
                className="flex gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (chat.trim() && (await act({ action: "chat", text: chat }))) setChat("");
                }}
              >
                <input
                  value={chat}
                  onChange={(e) => setChat(e.target.value)}
                  placeholder="Message"
                  aria-label="Chat message"
                  className={cn(inputClass, "min-w-0 flex-1")}
                />
                <Button size="sm" type="submit" disabled={!chat.trim()}>
                  Send
                </Button>
              </form>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function Summary({ title, children }: { title: string; children: React.ReactNode[] }) {
  return (
    <div>
      <h3 className="mb-1 label-caps text-ink-500">{title}</h3>
      {children.length ? (
        <ul className="flex flex-col gap-1 text-small text-ink-900">{children}</ul>
      ) : (
        <p className="text-small text-ink-500">Nothing yet.</p>
      )}
    </div>
  );
}
