"use client";

import { FileText, ImageIcon, Mail, Phone, RotateCcw, RotateCw, Send, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AiMark } from "@/components/ai/marks";
import { AiOnly, useAiEnabled } from "@/components/ai/ai-switch";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import { emailsWaiting } from "@/lib/admin-flow/derive";
import { answersFrom, highlight } from "@/lib/admin-flow/email-reading";
import {
  FIELD_LABEL,
  missingFrom,
  REFERRER_TYPES,
  servicesIn,
  URGENCIES,
  type Answers,
  type FieldKey,
} from "@/lib/admin-flow/referral-fields";
import { fillMessage } from "@/lib/admin-flow/referrer-messages";
import { clock, dayShort } from "@/lib/admin-flow/time";
import {
  DISCIPLINES,
  PROGRAMS,
  SERVICE_NAME,
  type FlowState,
  type IntakeEmail,
} from "@/lib/admin-flow/types";
import { MatchNote, Pills, Step, useMatches } from "./intake-bits";
import { act, setQueryParam, useFlow, useQueryParam } from "./use-flow";
import { Empty, FlowHeader, FlowScreen } from "./ui";

const LONG: FieldKey[] = ["reason", "goals", "safety"];
const SECTIONS: { title: string; keys: FieldKey[] }[] = [
  { title: "Patient", keys: ["first", "last", "dob", "medicare", "street", "suburb", "postcode"] },
  {
    title: "Who books visits",
    keys: ["contactName", "contactRelation", "contactPhone", "contactEmail"],
  },
  {
    title: "What they need",
    keys: ["services", "program", "fundingRef", "urgency", "reason", "goals", "safety"],
  },
  {
    title: "Who referred",
    keys: ["referrerName", "referrerType", "referrerOrg", "referrerEmail", "referrerPhone"],
  },
];
const sourceLabel = {
  letter: "From the letter",
  email: "From the email",
  signature: "From the signature",
};

const received = (e: IntakeEmail) =>
  e.receivedD === 0
    ? `Today ${clock(e.receivedMin)}`
    : `${dayShort(e.receivedD)} ${clock(e.receivedMin)}`;

export function EmailCheck() {
  return <FlowScreen>{(state) => <View state={state} />}</FlowScreen>;
}

function View({ state }: { state: FlowState }) {
  const linked = useQueryParam("id");
  const [picked, setPicked] = useState<string | null>(null);
  const waiting = emailsWaiting(state);
  const notReferrals = (state.intakeEmails ?? []).filter((e) => e.status === "not-referral");
  const id = picked ?? linked;
  const open = waiting.find((e) => e.id === id) ?? waiting[0];
  const pick = (next: string) => {
    setPicked(next);
    setQueryParam("id", next);
  };

  return (
    <div className="space-y-5">
      <FlowHeader
        back={{ href: "/care/referrals", label: "Referrals" }}
        title="Check referrals from email"
        sub="Each email arrives filled in as a draft. Check it against the email, then send it on."
      />
      {!open ? (
        <Empty>
          <p>No emails waiting to be checked.</p>
          <ButtonLink href="/care/referrals" className="mt-4">
            Back to Referrals
          </ButtonLink>
        </Empty>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
          <div className="space-y-5">
            <section className="overflow-hidden rounded-card border border-border bg-surface">
              <h2 className="bg-sunken px-5 py-3 label-caps text-ink-500">
                Waiting · {waiting.length}
              </h2>
              <ul className="max-h-72 overflow-y-auto">
                {waiting.map((e) => (
                  <li key={e.id} className="border-t border-border">
                    <button
                      type="button"
                      aria-current={e.id === open.id}
                      onClick={() => pick(e.id)}
                      className={cn(
                        "flex w-full cursor-pointer items-start gap-3 border-l-4 px-4 py-3 text-left",
                        e.id === open.id
                          ? "border-l-accent-fill bg-accent-tint"
                          : "border-l-transparent hover:bg-sunken",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body font-semibold text-ink-900">
                          {e.from.name || e.from.email || "Unknown sender"}
                        </span>
                        <span className="block truncate text-small text-ink-500">{e.subject}</span>
                      </span>
                      <span className="flex-none text-caption text-ink-500">{received(e)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            <Original key={open.id} e={open} />
            {notReferrals.length > 0 && (
              <details className="rounded-card border border-border bg-surface px-5 py-3 text-small">
                <summary className="cursor-pointer font-semibold text-ink-900">
                  Not referrals · {notReferrals.length}
                </summary>
                <ul className="mt-2 divide-y divide-border">
                  {notReferrals.slice(0, 20).map((e) => (
                    <li key={e.id} className="flex items-center gap-3 py-2">
                      <span className="min-w-0 flex-1 truncate text-ink-700">{e.subject}</span>
                      <Button
                        size="sm"
                        onClick={() => void act({ type: "email.restore", id: e.id })}
                      >
                        <Undo2 className="size-3.5" aria-hidden="true" />
                        Put back
                      </Button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          <Draft key={open.id} state={state} e={open} />
        </div>
      )}
    </div>
  );
}

function Marked({ text, e }: { text: string; e: IntakeEmail }) {
  return (
    <p className="text-small leading-relaxed break-words whitespace-pre-wrap text-ink-900">
      {highlight(text, e.fields).map((part, i) =>
        part.key ? (
          <mark
            key={i}
            title={`Used for: ${FIELD_LABEL[part.key]}`}
            className="rounded-sm bg-watch-bg px-0.5 text-ink-900"
          >
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}

function Original({ e }: { e: IntakeEmail }) {
  return (
    <section className="rounded-card border border-border bg-surface">
      <div className="border-b border-border px-5 py-3.5">
        <h2 className="text-section font-semibold text-ink-900">{e.subject}</h2>
        <p className="mt-0.5 text-small break-words text-ink-500">
          {[e.from.name, e.from.email].filter(Boolean).join(" · ")} · {e.via.toLowerCase()} ·{" "}
          {received(e)}
        </p>
      </div>
      <div className="max-h-120 overflow-y-auto p-5">
        {e.body ? (
          <Marked text={e.body} e={e} />
        ) : (
          <p className="text-small text-ink-500">No message, only attachments.</p>
        )}
      </div>
      <div className="border-t border-border p-5">
        <h3 className="label-caps text-ink-500">Attachments · {e.files.length}</h3>
        {e.files.length === 0 && <p className="mt-2 text-small text-ink-500">None.</p>}
        <ul className="mt-2 space-y-2">
          {e.files.map((f) => {
            const Icon = f.mime.startsWith("image/") ? ImageIcon : FileText;
            return (
              <li
                key={f.id}
                className="rounded-control border border-dashed border-border-strong p-3"
              >
                <div className="flex items-center gap-2.5 text-small">
                  <Icon className="size-4 flex-none text-accent" aria-hidden="true" />
                  <a
                    href={`/api/care/intake/files/${f.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 truncate font-semibold text-accent"
                  >
                    {f.name}
                  </a>
                  <span className="text-caption text-ink-500">{f.size}</span>
                </div>
                {f.text ? (
                  <details className="mt-2 text-small">
                    <summary className="cursor-pointer font-semibold text-ink-700">
                      Show the words used
                    </summary>
                    <div className="mt-2 max-h-72 overflow-y-auto">
                      <Marked text={f.text} e={e} />
                    </div>
                  </details>
                ) : (
                  <p className="mt-1.5 text-caption font-semibold text-watch">
                    A picture or scan: open it and type in what it says
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-caption text-ink-500">
          Attachments are saved to the patient&apos;s documents.
        </p>
      </div>
    </section>
  );
}

function Draft({ state, e }: { state: FlowState; e: IntakeEmail }) {
  const router = useRouter();
  const aiOn = useAiEnabled();
  const { reload } = useFlow();
  const [edits, setEdits] = useState<Partial<Answers>>({});
  const [checked, setChecked] = useState<Set<FieldKey>>(new Set());
  const [reply, setReply] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const answers: Answers = { ...answersFrom(e.fields), ...edits };
  const missing = missingFrom(answers, e.via);
  const gaps = new Set(missing.map((m) => m.key));
  const matches = useMatches(state, answers);
  const set = (key: FieldKey, value: string) => setEdits((x) => ({ ...x, [key]: value }));
  const toCheck = (key: FieldKey) =>
    !!answers[key] &&
    edits[key] === undefined &&
    !checked.has(key) &&
    e.fields[key]?.sure === false;
  const checks = SECTIONS.flatMap((s) => s.keys).filter(toCheck).length;

  const draftReply = fillMessage(
    state,
    "info",
    {
      id: "{Reference}",
      first: answers.first || "the patient",
      referrer: {
        name: answers.referrerName,
        type: answers.referrerType,
        email: answers.referrerEmail,
      },
      bookingContact: { name: answers.contactName },
      services: [],
    },
    missing.map((m) => m.label),
  ).email;

  const run = async (name: string, action: Record<string, unknown>) => {
    setBusy(name);
    const done = await act({ type: name, id: e.id, answers, ...action });
    setBusy(null);
    return done;
  };
  const save = async (ask: boolean) => {
    const done = await run("email.save", { ask, reply: reply ?? undefined });
    if (!done) return;
    const r = done.state.referrals.find((x) => x.emailId === e.id);
    if (r?.pills.some((p) => p.label === "Possible duplicate"))
      router.push(`/care/referrals/${r.id}/duplicate`);
    else if (!emailsWaiting(done.state).length) router.push("/care/referrals");
  };
  const readAgain = async () => {
    setBusy("read");
    try {
      await api("/api/care/intake/email", { method: "PUT", body: { id: e.id } });
      reload();
      toast("Read again");
    } catch (error) {
      toast(error instanceof Error ? error.message : "That didn't work", { tone: "error" });
    }
    setBusy(null);
  };

  const canAsk = !!answers.first.trim() && !!answers.last.trim();
  return (
    <section className="rounded-card border border-border bg-surface">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border p-5">
        <div>
          <h2 className="text-h2 font-bold text-ink-900">
            {[answers.first, answers.last].filter(Boolean).join(" ") || "Name not found"}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            {e.readBy === "ai" ? (
              <AiMark>AI draft · needs your approval</AiMark>
            ) : (
              <span className="text-small text-ink-500">Filled in by rules from the email</span>
            )}
            <AiOnly>
              <Button
                size="sm"
                variant="ghost"
                loading={busy === "read"}
                onClick={() => void readAgain()}
              >
                <RotateCw className="size-3.5" aria-hidden="true" />
                {e.readBy === "ai" ? "Read again" : "Read with AI"}
              </Button>
            </AiOnly>
            {!aiOn && <span className="sr-only">Read by rules only</span>}
          </div>
        </div>
        <Button
          loading={busy === "email.notReferral"}
          onClick={() => void run("email.notReferral", {})}
        >
          Not a referral
        </Button>
      </header>

      <Step n={1} title="Is this someone we know?">
        <MatchNote matches={matches} ready={!!answers.first && !!answers.last} />
      </Step>

      <Step
        n={2}
        title="Check the details"
        aside={
          <span className="flex gap-2">
            {checks > 0 && <Tag tone="watch">{checks} to check</Tag>}
            <Tag tone={missing.length ? "over" : "healthy"}>
              {missing.length ? `${missing.length} missing` : "Nothing missing"}
            </Tag>
          </span>
        }
      >
        <div className="space-y-6">
          {SECTIONS.map((section) => (
            <fieldset key={section.title}>
              <legend className="mb-3 label-caps text-ink-500">{section.title}</legend>
              <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">
                {section.keys.map((k) => (
                  <Answer
                    key={k}
                    k={k}
                    value={answers[k]}
                    onChange={(v) => set(k, v)}
                    missing={gaps.has(k) || (k === "last" && gaps.has("first") && !answers.last)}
                    check={toCheck(k)}
                    onChecked={() => setChecked((c) => new Set(c).add(k))}
                    from={
                      edits[k] !== undefined
                        ? "Entered by you"
                        : e.fields[k]?.source
                          ? sourceLabel[e.fields[k].source]
                          : null
                    }
                  />
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </Step>

      {missing.length > 0 && (
        <Step
          n={3}
          title="Ask for what is missing"
          aside={
            <Button
              size="sm"
              loading={busy === "email.callTask"}
              onClick={() => void run("email.callTask", {})}
            >
              <Phone className="size-3.5" aria-hidden="true" />
              Call the patient
            </Button>
          }
        >
          <label className="block text-caption font-semibold text-ink-700">
            Reply to {answers.referrerName || "the referrer"}
            {answers.referrerEmail ? ` · ${answers.referrerEmail}` : ""}
            <textarea
              value={reply ?? draftReply}
              onChange={(ev) => setReply(ev.target.value)}
              rows={9}
              className={cn(inputClass, "mt-1 h-auto py-2.5 font-normal")}
            />
          </label>
          <div className="mt-1.5 flex items-center justify-between gap-3 text-caption text-ink-500">
            <span>The reference number is filled in when it is sent.</span>
            {reply !== null && (
              <Button size="sm" variant="ghost" onClick={() => setReply(null)}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Start again
              </Button>
            )}
          </div>
        </Step>
      )}

      <footer className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 rounded-b-card border-t border-border bg-surface px-5 py-4">
        <p className="mr-auto text-small text-ink-500">
          {!canAsk
            ? "Add the patient's name to save this."
            : missing.length
              ? `Can't go to review yet: ${missing.length} missing.`
              : "Everything needed is here."}
        </p>
        {missing.length > 0 && (
          <Button
            disabled={!canAsk}
            loading={busy === "email.save"}
            onClick={() => void save(true)}
          >
            <Mail className="size-4" aria-hidden="true" />
            Save to Needs info and ask the referrer
          </Button>
        )}
        <Button
          variant="primary"
          disabled={missing.length > 0}
          loading={busy === "email.save" && !missing.length}
          onClick={() => void save(false)}
        >
          <Send className="size-4" aria-hidden="true" />
          Send to Needs review
        </Button>
      </footer>
    </section>
  );
}

function Answer({
  k,
  value,
  onChange,
  missing,
  check,
  onChecked,
  from,
}: {
  k: FieldKey;
  value: string;
  onChange: (v: string) => void;
  missing: boolean;
  check: boolean;
  onChecked: () => void;
  from: string | null;
}) {
  const id = `answer-${k}`;
  const edge = missing ? "border-over" : check ? "border-watch-dot" : "";
  const picks =
    k === "program"
      ? PROGRAMS
      : k === "urgency"
        ? URGENCIES
        : k === "referrerType"
          ? REFERRER_TYPES
          : null;
  const chosen = servicesIn(value);
  return (
    <div className={cn("min-w-0", (LONG.includes(k) || k === "services") && "md:col-span-2")}>
      <div className="mb-1 flex min-h-6 items-center gap-2">
        <label htmlFor={id} className="flex-1 text-caption font-semibold text-ink-700">
          {FIELD_LABEL[k]}
        </label>
        {missing ? (
          <Tag tone="over">Missing</Tag>
        ) : check ? (
          <button
            type="button"
            onClick={onChecked}
            title="Mark as right"
            className="cursor-pointer rounded-tag"
          >
            <Tag tone="watch">Check</Tag>
          </button>
        ) : null}
        {value && from && <span className="text-caption text-ink-500">{from}</span>}
      </div>
      {k === "services" ? (
        <Pills
          label={FIELD_LABEL[k]}
          options={DISCIPLINES.map((d) => ({ id: d, label: SERVICE_NAME[d] }))}
          value={chosen}
          onChange={(d) =>
            onChange(
              DISCIPLINES.filter((x) => (x === d ? !chosen.includes(x) : chosen.includes(x))).join(
                ", ",
              ),
            )
          }
        />
      ) : picks ? (
        <Select id={id} value={value} onChange={(ev) => onChange(ev.target.value)} className={edge}>
          <option value="">Not set</option>
          {picks.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>
      ) : LONG.includes(k) ? (
        <textarea
          id={id}
          value={value}
          rows={2}
          onChange={(ev) => onChange(ev.target.value)}
          className={cn(inputClass, "h-auto py-2", edge)}
        />
      ) : (
        <input
          id={id}
          value={value}
          placeholder={k === "dob" ? "DD/MM/YYYY" : undefined}
          aria-invalid={missing || undefined}
          onChange={(ev) => onChange(ev.target.value)}
          className={cn(inputClass, edge)}
        />
      )}
    </div>
  );
}
