"use client";

import { AlertTriangle, Ban, Check, MessageSquareX, Phone, RefreshCw } from "lucide-react";
import { useState } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import { Select } from "@/components/ui/select";
import { SortTh, useSort } from "@/components/ui/sort";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { firstName, openTexts, textNeedsFix } from "@/lib/admin-flow/derive";
import { clock, dayShort } from "@/lib/admin-flow/time";
import type { FailedText, FlowState } from "@/lib/admin-flow/types";
import { QueueFilters, useQueueFilters } from "./queue-filters";
import { act, setQueryParam, useQueryParam } from "./use-flow";
import { Footnote, FlowScreen, GroupRow, td, th } from "./ui";

export function FailedTexts() {
  return <FlowScreen>{(state) => <List state={state} />}</FlowScreen>;
}

function reasonLook(t: FailedText): { label: string; cls: string } {
  const digits = t.to.number.replace(/\s+/g, "").length;
  switch (t.reason) {
    case "short":
      return { label: `Too short · ${digits} digits`, cls: "bg-over-bg text-over" };
    case "not-in-service":
      return { label: "Not in service", cls: "bg-over-bg text-over" };
    case "landline":
      return { label: "Landline · can't get texts", cls: "bg-watch-bg text-watch" };
    case "phone-off":
      return { label: "Phone off · try again later", cls: "bg-sunken text-ink-700" };
    case "stop":
      return { label: "Replied STOP · call instead", cls: "bg-sunken text-ink-700" };
  }
}

const sent = (t: FailedText) =>
  t.sentD === 0 ? `Today ${clock(t.sentMin)}` : `${dayShort(t.sentD)} ${clock(t.sentMin)}`;

function List({ state }: { state: FlowState }) {
  const wanted = useQueryParam("id");
  const [picked, setSel] = useState<string | null>(null);
  // A link to one item opens it; a click in the list wins after that.
  const sel = picked ?? wanted;
  const f = useQueueFilters(state);
  const sort = useSort();
  const all = openTexts(state);
  const open = sort.apply(
    all.filter((t) => f.match({ ...t, words: `${t.to.name} ${t.to.number} ${t.message}` })),
    {
      patient: (t) => t.patient,
      message: (t) => t.sentD * 1440 + t.sentMin,
      to: (t) => t.to.name,
      why: (t) => reasonLook(t).label,
    },
  );
  const fix = open.filter((t) => textNeedsFix(t.reason));
  const nothing = open.filter((t) => !textNeedsFix(t.reason));
  const selected = state.texts.find((t) => t.id === sel) ?? fix[0] ?? nothing[0];
  return (
    <div className="space-y-4">
      <header>
        <PageTitle>Failed texts</PageTitle>
        <p className="mt-1 text-body text-ink-700">
          Confirmations, reminders and replies that didn&apos;t reach the family, and what each one
          held up.
        </p>
      </header>
      <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-card border border-border bg-surface px-4 py-2.5 text-small font-semibold text-ink-900">
        <span className="flex items-center gap-2">
          <AlertTriangle className="size-4 text-over" aria-hidden="true" />
          {fix.length} number{fix.length === 1 ? "" : "s"} to fix
        </span>
        <span className="flex items-center gap-2">
          <RefreshCw className="size-4 text-accent" aria-hidden="true" />
          Phone off: try again later, or call
        </span>
        <span className="flex items-center gap-2">
          <Ban className="size-4 text-ink-500" aria-hidden="true" />
          STOP or landline: call instead, never text
        </span>
      </div>
      <div className="grid items-start gap-5 xl:has-[>aside]:grid-cols-[minmax(0,1fr)_340px] 2xl:has-[>aside]:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-3">
          <QueueFilters
            state={state}
            f={f}
            hide={["therapy", "therapist"]}
            placeholder="Patient, contact or number"
          />
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full min-w-180 border-collapse text-small">
              <thead>
                <tr>
                  <SortTh sort={sort} id="patient" className={th}>
                    Patient
                  </SortTh>
                  <SortTh sort={sort} id="message" className={th}>
                    Message
                  </SortTh>
                  <SortTh sort={sort} id="to" className={th}>
                    Sent to
                  </SortTh>
                  <SortTh sort={sort} id="why" className={th}>
                    Why it failed
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {[
                  { key: "fix", label: "Number needs fixing", list: fix },
                  { key: "ok", label: "Nothing to fix", list: nothing },
                ]
                  .filter((g) => g.list.length)
                  .map((g) => [
                    <GroupRow
                      key={g.key}
                      label={g.label}
                      count={g.list.length}
                      tone="neutral"
                      cols={4}
                    />,
                    ...g.list.map((t) => {
                      const r = reasonLook(t);
                      const isSel = selected?.id === t.id;
                      return (
                        <tr
                          key={t.id}
                          onClick={() => {
                            setSel(t.id);
                            setQueryParam("id", t.id);
                          }}
                          className={cn(
                            "cursor-pointer border-t border-border hover:bg-sunken/60",
                            isSel &&
                              "bg-accent-tint/40 shadow-[inset_4px_0_0_var(--color-accent-fill)]",
                          )}
                        >
                          <td className={td}>
                            <b className="block text-body text-ink-900">{t.patient}</b>
                            <span className="text-ink-500">
                              {t.program} · {t.sub}
                            </span>
                          </td>
                          <td className={td}>
                            <b className="block text-ink-900">{t.message}</b>
                            <span className="text-ink-500">{sent(t)}</span>
                          </td>
                          <td className={td}>
                            <b className="block text-ink-900">
                              {t.to.relation && t.to.relation !== "self"
                                ? `${t.to.name}, ${t.to.relation}`
                                : t.to.name}
                            </b>
                            <span className="font-mono text-ink-700">{t.to.number}</span>
                          </td>
                          <td className={td}>
                            <span
                              className={cn(
                                "rounded-tag px-2.5 py-1 text-caption font-semibold whitespace-nowrap",
                                r.cls,
                              )}
                            >
                              {r.label}
                            </span>
                          </td>
                        </tr>
                      );
                    }),
                  ])}
                {open.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-10 text-center text-ink-500">
                      {f.on ? "No text matches these filters." : "No failed texts."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Footnote
            left={`${open.length} failed text${open.length === 1 ? "" : "s"} to deal with`}
            right="New numbers are checked when they are typed in"
          />
        </div>
        {selected && <Detail key={selected.id} t={selected} />}
      </div>
    </div>
  );
}

function check(number: string) {
  const n = number.replace(/\s+/g, "");
  if (!n) return null;
  if (/^04\d{8}$/.test(n)) return null;
  if (n.startsWith("0") && !n.startsWith("04"))
    return "That's a landline. Landlines can't receive texts.";
  return "A mobile has 10 digits and starts with 04";
}

function Detail({ t }: { t: FailedText }) {
  const who = firstName(t.to.name);
  const [number, setNumber] = useState("");
  const [by, setBy] = useState(`Phone call with ${who}`);
  const [resend, setResend] = useState(true);
  const [updateAll, setUpdateAll] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const needsFix = textNeedsFix(t.reason);
  const err = check(number);
  const save = async () => {
    setBusy("save");
    await act({ type: "text.fix", id: t.id, number, resend, updateAll, confirmedBy: by });
    setBusy(null);
  };
  const done = async () => {
    setBusy("done");
    await act({ type: "text.done", id: t.id });
    setBusy(null);
  };
  return (
    <aside className="rounded-card border border-border bg-surface p-5 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-small font-semibold text-over">
          <MessageSquareX className="size-4" aria-hidden="true" />
          {t.status === "fixed" ? "Fixed" : "Text not delivered"}
        </span>
        <span className="rounded-tag bg-over-bg px-2.5 py-1 text-caption font-semibold text-over">
          {sent(t)}
        </span>
      </div>
      <h2 className="mt-2 text-h2 font-bold text-ink-900">{t.patient}</h2>
      <p className="text-small text-ink-500">
        Sent to {t.to.name}
        {t.to.relation ? ` (${t.to.relation})` : ""}, booking contact
      </p>
      <blockquote className="mt-3 rounded-card border-l-4 border-border-strong bg-sunken px-4 py-3 text-body text-ink-900">
        &ldquo;{t.body}&rdquo;
      </blockquote>
      <p className="mt-3 flex gap-2 text-body text-ink-900">
        <AlertTriangle className="mt-1 size-4 flex-none text-over" aria-hidden="true" />
        {t.heldUp}
      </p>
      {t.status === "fixed" ? (
        <p className="mt-4 flex items-center gap-2 rounded-card bg-healthy-bg px-4 py-3 text-small font-semibold text-healthy">
          <Check className="size-4" aria-hidden="true" />
          Number saved: <span className="font-mono">{t.to.number}</span>
        </p>
      ) : needsFix && t.reason !== "landline" ? (
        <>
          <p className="mt-4 border-t border-dashed border-border pt-4 label-caps text-ink-700">
            Fix the number
          </p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="text-caption font-semibold text-ink-700">
              Number on file
              <input
                className={cn(inputClass, "mt-1 bg-sunken font-mono")}
                value={t.to.number}
                readOnly
              />
            </label>
            <label className="text-caption font-semibold text-ink-700">
              Correct number <span className="text-over">*</span>
              <input
                className={cn(inputClass, "mt-1 font-mono", err && "border-over")}
                value={number}
                inputMode="tel"
                placeholder="04xx xxx xxx"
                aria-invalid={Boolean(err)}
                onChange={(e) => setNumber(e.target.value)}
              />
            </label>
          </div>
          {err && <p className="mt-1 text-caption font-semibold text-over">{err}</p>}
          <label className="mt-3 block w-1/2 text-caption font-semibold text-ink-700">
            Confirmed by
            <Select className="mt-1" value={by} onChange={(e) => setBy(e.target.value)}>
              <option>Phone call with {who}</option>
              <option>Email from {who}</option>
              <option>Referral form</option>
            </Select>
          </label>
          {[
            [
              resend,
              setResend,
              `Resend the ${t.message.split(":")[0]?.toLowerCase()} text to the new number`,
            ],
            [updateAll, setUpdateAll, `Update ${who} in every record where they are a contact`],
          ].map(([on, set, label]) => (
            <label
              key={String(label)}
              className={cn(
                "mt-2 flex cursor-pointer items-center gap-2.5 rounded-card border px-3 py-2.5 text-small font-semibold text-ink-900",
                on ? "border-accent-fill bg-accent-tint/30" : "border-border",
              )}
            >
              <input
                type="checkbox"
                checked={Boolean(on)}
                onChange={() => (set as (v: boolean) => void)(!on)}
                className="size-4 accent-(--color-accent-fill)"
              />
              {String(label)}
            </label>
          ))}
          <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
            <Button onClick={() => toast(`Calling ${who}`, { detail: t.to.number })}>
              <Phone className="size-4" aria-hidden="true" />
              Call {who}
            </Button>
            <Button
              variant="primary"
              disabled={!number.trim() || Boolean(err)}
              loading={busy === "save"}
              onClick={() => void save()}
            >
              {resend ? "Save and resend" : "Save number"}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-4 rounded-card bg-sunken px-4 py-3 text-small text-ink-700">
            {t.reason === "phone-off"
              ? "The phone was off, so the number itself is fine. Call, or send it again later."
              : t.reason === "stop"
                ? `${who} replied STOP, so Medisense never texts this number again. Call instead.`
                : "This is a landline, which can't receive texts. Call, and ask for a mobile."}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button onClick={() => toast(`Calling ${who}`, { detail: t.to.number })}>
              <Phone className="size-4" aria-hidden="true" />
              Call {who}
            </Button>
            <Button variant="primary" loading={busy === "done"} onClick={() => void done()}>
              Mark as done
            </Button>
          </div>
        </>
      )}
    </aside>
  );
}
