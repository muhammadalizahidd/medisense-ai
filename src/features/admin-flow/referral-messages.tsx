"use client";

import { Mail, MessageSquare } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tag, type TagTone } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import {
  DEFAULT_MESSAGES,
  EMAIL_TAGS,
  fillMessage,
  MESSAGE_INFO,
  MESSAGE_KEYS,
  messagesToCheck,
  templateOf,
  templateProblem,
  TEXT_TAGS,
} from "@/lib/admin-flow/referrer-messages";
import { clock, dayShort } from "@/lib/admin-flow/time";
import type { FlowState, MessageKey, MessageTemplate, SentMessage } from "@/lib/admin-flow/types";
import { act } from "./use-flow";
import { Empty, FlowHeader, FlowScreen, Footnote, Panel, td, th } from "./ui";

export function ReferralMessages() {
  return <FlowScreen>{(state) => <View state={state} />}</FlowScreen>;
}

function View({ state }: { state: FlowState }) {
  const [key, setKey] = useState<MessageKey>("received");
  const waiting = messagesToCheck(state);
  return (
    <div className="space-y-5">
      <FlowHeader
        back={{ href: "/care/referrals", label: "Referrals" }}
        title="Messages to the people who refer"
        sub="Sent by themselves as a referral moves: an email to the referrer and a text to the family or patient."
      />

      {waiting.length > 0 && (
        <Panel
          title="Check before it goes"
          aside={<Tag tone="watch">{waiting.length} waiting</Tag>}
          pad={false}
        >
          <ul className="divide-y divide-border">
            {waiting.map((m) => (
              <ToCheck key={m.id} m={m} />
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-card border border-border bg-surface">
          <h2 className="bg-sunken px-5 py-3 label-caps text-ink-500">
            Automatic messages · {MESSAGE_KEYS.length}
          </h2>
          {MESSAGE_KEYS.map((k) => {
            const t = templateOf(state, k);
            return (
              <div
                key={k}
                className={cn(
                  "flex items-center gap-3 border-t border-l-4 border-t-border pr-4",
                  k === key ? "border-l-accent-fill bg-accent-tint" : "border-l-transparent",
                )}
              >
                <button
                  type="button"
                  aria-current={k === key}
                  onClick={() => setKey(k)}
                  className="min-w-0 flex-1 cursor-pointer py-3 pl-4 text-left"
                >
                  <span className="block text-body font-semibold text-ink-900">
                    {MESSAGE_INFO[k].label}
                  </span>
                  <span className="block text-small text-ink-500">{MESSAGE_INFO[k].when}</span>
                </button>
                <Switch
                  on={t.on}
                  label={`Send ${MESSAGE_INFO[k].label.toLowerCase()}`}
                  onToggle={() => void act({ type: "message.edit", key: k, ...t, on: !t.on })}
                />
              </div>
            );
          })}
        </section>
        <Editor key={key} state={state} k={key} />
      </div>

      <Sent state={state} />
    </div>
  );
}

type Part = "email" | "text";

function Editor({ state, k }: { state: FlowState; k: MessageKey }) {
  const saved = templateOf(state, k);
  const [draft, setDraft] = useState<Pick<MessageTemplate, "subject" | "email" | "text">>({
    subject: saved.subject,
    email: saved.email,
    text: saved.text,
  });
  const [preview, setPreview] = useState(false);
  const [about, setAbout] = useState("");
  const [part, setPart] = useState<Part>("email");
  const [busy, setBusy] = useState(false);
  const emailBox = useRef<HTMLTextAreaElement>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);
  const changed = (["subject", "email", "text"] as const).some((f) => draft[f] !== saved[f]);
  const usual = DEFAULT_MESSAGES[k];
  const isUsual = (["subject", "email", "text"] as const).every((f) => draft[f] === usual[f]);
  const problem = templateProblem(draft);
  const referral = state.referrals.find((r) => r.id === about) ?? state.referrals[0];

  const insert = (tag: string) => {
    const box = (part === "email" ? emailBox : textBox).current;
    const at = box?.selectionStart ?? draft[part].length;
    const end = box?.selectionEnd ?? at;
    const word = `{${tag}}`;
    setDraft((d) => ({ ...d, [part]: d[part].slice(0, at) + word + d[part].slice(end) }));
    requestAnimationFrame(() => {
      box?.focus();
      box?.setSelectionRange(at + word.length, at + word.length);
    });
  };
  const filled = referral
    ? fillMessage(
        { ...state, messageSettings: { ...state.messageSettings, [k]: { ...draft, on: true } } },
        k,
        referral,
        referral.checks.filter((c) => c.ok !== true).map((c) => c.label),
      )
    : null;

  return (
    <Panel
      title={MESSAGE_INFO[k].label}
      aside={
        <div className="flex items-center gap-2">
          {preview && (
            <Select
              aria-label="Preview with"
              value={referral?.id ?? ""}
              onChange={(e) => setAbout(e.target.value)}
              chip
              prefix="Referral"
            >
              {state.referrals.slice(0, 40).map((r) => (
                <option key={r.id} value={r.id}>
                  {`${r.first} ${r.last}`}
                </option>
              ))}
            </Select>
          )}
          <Button size="sm" aria-pressed={preview} onClick={() => setPreview((p) => !p)}>
            {preview ? "Back to editing" : "Preview"}
          </Button>
        </div>
      }
    >
      {preview ? (
        filled ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="rounded-card border border-border p-5">
              <Head icon={Mail}>Email to {referral?.referrer.name || "the referrer"}</Head>
              <p className="mt-3 font-semibold text-ink-900">{filled.subject}</p>
              <p className="mt-3 text-small leading-relaxed whitespace-pre-wrap text-ink-900">
                {filled.email}
              </p>
            </div>
            <div className="rounded-card bg-sunken p-5">
              <Head icon={MessageSquare}>
                Text to {referral?.bookingContact.name || "the family"}
              </Head>
              <p className="mt-3 rounded-card bg-surface p-3.5 text-small whitespace-pre-wrap text-ink-900">
                {filled.text}
              </p>
            </div>
          </div>
        ) : (
          <Empty>There is no referral to preview with yet.</Empty>
        )
      ) : (
        <div className="space-y-5">
          <div className="space-y-3">
            <Head icon={Mail}>Email to the referrer</Head>
            <label className="block text-caption font-semibold text-ink-700">
              Subject
              <input
                value={draft.subject}
                onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))}
                className={cn(inputClass, "mt-1 font-normal")}
              />
            </label>
            <label className="block text-caption font-semibold text-ink-700">
              Message
              <textarea
                ref={emailBox}
                rows={11}
                value={draft.email}
                onFocus={() => setPart("email")}
                onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
                className={cn(inputClass, "mt-1 h-auto py-2.5 font-normal")}
              />
            </label>
          </div>
          <div className="space-y-3">
            <Head icon={MessageSquare}>Text to the family or patient</Head>
            <textarea
              ref={textBox}
              aria-label="Text message"
              rows={3}
              value={draft.text}
              onFocus={() => setPart("text")}
              onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
              className={cn(inputClass, "h-auto py-2.5")}
            />
            <p className="flex justify-between text-caption text-ink-500">
              <span>Texts never include health details.</span>
              <span>{draft.text.length} characters</span>
            </p>
          </div>
          <div>
            <p className="mb-2 text-caption font-semibold text-ink-700">
              Tags fill in by themselves. Add one to the {part}:
            </p>
            <div className="flex flex-wrap gap-2">
              {(part === "text" ? TEXT_TAGS : EMAIL_TAGS).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => insert(t)}
                  className="h-8 cursor-pointer rounded-tag bg-accent-tint px-3 text-caption font-semibold text-accent hover:bg-sunken"
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            {problem && (
              <p role="alert" className="mr-auto text-small font-medium text-over">
                {problem}
              </p>
            )}
            {!isUsual && (
              <Button
                variant="ghost"
                onClick={() =>
                  setDraft({ subject: usual.subject, email: usual.email, text: usual.text })
                }
              >
                Use the usual words
              </Button>
            )}
            <Button
              variant="primary"
              loading={busy}
              disabled={!changed || !!problem}
              onClick={async () => {
                setBusy(true);
                await act({ type: "message.edit", key: k, on: saved.on, ...draft });
                setBusy(false);
              }}
            >
              Save message
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}

function Head({ icon: Icon, children }: { icon: typeof Mail; children: React.ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 text-small font-semibold text-ink-900">
      <Icon className="size-4 text-accent" aria-hidden="true" />
      {children}
    </h3>
  );
}

function ToCheck({ m }: { m: SentMessage }) {
  const [body, setBody] = useState(m.email.body);
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (type: string) => {
    setBusy(type);
    await act({ type, id: m.id, body });
    setBusy(null);
  };
  return (
    <li className="p-5">
      <p className="text-body font-semibold text-ink-900">
        {m.patient} · {MESSAGE_INFO[m.key].label.toLowerCase()}
      </p>
      <p className="text-small text-ink-500">
        To {m.email.name || "the referrer"}
        {m.email.to ? ` · ${m.email.to}` : " · no email on the referral"} ·{" "}
        <Link href={`/care/referrals/${m.referralId}`}>{m.referralId}</Link>
      </p>
      <textarea
        aria-label="Email"
        rows={8}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className={cn(inputClass, "mt-3 h-auto py-2.5")}
      />
      <div className="mt-3 flex justify-end gap-2">
        <Button loading={busy === "message.stop"} onClick={() => void run("message.stop")}>
          Don&apos;t send
        </Button>
        <Button
          variant="primary"
          disabled={!body.trim()}
          loading={busy === "message.approve"}
          onClick={() => void run("message.approve")}
        >
          Approve and send
        </Button>
      </div>
    </li>
  );
}

function emailStatus(m: SentMessage): { label: string; tone: TagTone } {
  if (m.state === "to-check") return { label: "Waiting for you", tone: "watch" };
  if (m.state === "stopped") return { label: "Not sent, stopped", tone: "neutral" };
  if (m.email.openedMin !== undefined)
    return {
      label: `Opened ${m.email.openedD === 0 ? "" : `${dayShort(m.email.openedD ?? 0)} `}${clock(m.email.openedMin)}`,
      tone: "healthy",
    };
  switch (m.email.status) {
    case "sent":
      return { label: "Sent", tone: "healthy" };
    case "tracked":
      return { label: "Sent with tracking link", tone: "healthy" };
    case "waiting":
    case "sending":
      return { label: "Sending", tone: "available" };
    case "failed":
      return { label: "Couldn't be sent", tone: "over" };
    case "no-service":
      return { label: "Not sent, email isn't set up", tone: "watch" };
    case "no-address":
      return { label: "No email address", tone: "watch" };
    case "example":
      return { label: "Example, not sent", tone: "neutral" };
  }
}

function Sent({ state }: { state: FlowState }) {
  const [all, setAll] = useState(false);
  const list = (state.sentMessages ?? []).filter((m) => m.state !== "to-check");
  const shown = all ? list : list.slice(0, 15);
  return (
    <section className="space-y-3">
      <h2 className="text-section font-semibold text-ink-900">Recently sent</h2>
      {list.length === 0 ? (
        <Empty>Nothing sent yet. Messages show here as referrals move.</Empty>
      ) : (
        <>
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full min-w-220 border-collapse text-small">
              <thead>
                <tr>
                  {["Referral", "Message", "When", "Email to referrer", "Text to family"].map(
                    (h) => (
                      <th key={h} className={th}>
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {shown.map((m) => {
                  const e = emailStatus(m);
                  return (
                    <tr key={m.id} className="border-t border-border">
                      <td className={td}>
                        <Link
                          href={`/care/referrals/${m.referralId}`}
                          className="block font-semibold text-ink-900"
                        >
                          {m.patient}
                        </Link>
                        <span className="font-mono text-caption text-ink-500">{m.referralId}</span>
                      </td>
                      <td className={td}>{MESSAGE_INFO[m.key].label}</td>
                      <td className={td}>
                        {m.d === 0 ? "Today" : dayShort(m.d)} {clock(m.min)}
                      </td>
                      <td className={td}>
                        <Tag tone={e.tone}>{e.label}</Tag>
                        <span className="mt-1 block text-caption text-ink-500">
                          {m.email.name || "No name"}
                        </span>
                      </td>
                      <td className={td}>
                        <Tag tone="neutral">
                          {m.text.status === "no-number" ? "No mobile" : "Not sent"}
                        </Tag>
                        <span className="mt-1 block text-caption text-ink-500">
                          {m.text.status === "no-number"
                            ? "Add one to the referral"
                            : "No text service connected"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Footnote
            left={`Showing ${shown.length} of ${list.length}`}
            right={
              list.length > 15 && (
                <Button size="sm" variant="ghost" onClick={() => setAll((x) => !x)}>
                  {all ? "Show fewer" : "Show all"}
                </Button>
              )
            }
          />
        </>
      )}
    </section>
  );
}
