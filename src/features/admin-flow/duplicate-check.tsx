"use client";

import { Bell, FileText, ListChecks, MoveRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import { Tag, type TagTone } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import {
  compareRows,
  matchesFor,
  type CompareRow,
  type Match,
  type RowResult,
} from "@/lib/admin-flow/referral-duplicates";
import { dayShort } from "@/lib/admin-flow/time";
import { SERVICE_NAME, type FlowState, type Referral } from "@/lib/admin-flow/types";
import { After, Step } from "./intake-bits";
import { act } from "./use-flow";
import { Empty, FlowHeader, FlowScreen, td, th } from "./ui";

const resultTone: Record<RowResult, TagTone> = {
  Same: "healthy",
  "Fills a gap": "available",
  "Adds a service": "available",
  Different: "watch",
  Kept: "neutral",
};
const keyOf = (m: Match) => `${m.kind}:${m.id}`;
const kindOf = (m: Match) =>
  m.kind === "referral"
    ? `Open referral ${m.id}`
    : m.kind === "patient"
      ? "Patient"
      : "Patient record";

export function DuplicateCheck({ id }: { id: string }) {
  return (
    <FlowScreen>
      {(state) => {
        const r = state.referrals.find((x) => x.id === id);
        if (!r) {
          const into = state.merged?.find((m) => m.id === id)?.into;
          return (
            <Empty>
              <p>
                {into
                  ? `${id} was added to ${into}.`
                  : "This referral isn't in the inbox any more."}
              </p>
              <ButtonLink
                className="mt-4"
                href={into ? `/care/referrals/${into}` : "/care/referrals"}
              >
                {into ? `Open ${into}` : "Back to Referrals"}
              </ButtonLink>
            </Empty>
          );
        }
        return <View state={state} r={r} />;
      }}
    </FlowScreen>
  );
}

function View({ state, r }: { state: FlowState; r: Referral }) {
  const matches = matchesFor(state, r);
  const [picked, setPicked] = useState<string | null>(null);
  const open = matches.find((m) => keyOf(m) === picked) ?? matches[0];
  const strong = matches.filter((m) => m.strong);
  const weak = matches.filter((m) => !m.strong);
  const flagged = r.pills.some((p) => p.label === "Possible duplicate");
  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="text-small">
        <Link href="/care/referrals" className="font-semibold text-accent">
          Referrals
        </Link>
        <span className="text-ink-500"> › </span>
        <Link href={`/care/referrals/${r.id}`} className="font-semibold text-accent">
          {r.id}
        </Link>
        <span className="text-ink-500"> › Duplicate check</span>
      </nav>
      <FlowHeader
        title={`Is this the same ${r.first} ${r.last}?`}
        sub="Name, date of birth, mobile and Medicare number are compared with every patient and open referral. You decide."
      />
      {!open ? (
        <Empty>
          <p>
            {flagged
              ? `${r.first} ${r.last} was marked as a possible duplicate, but no one here shares their details.`
              : `No matches left for ${r.first} ${r.last}.`}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {flagged && (
              <Button
                variant="primary"
                onClick={() => void act({ type: "referral.duplicate", id: r.id })}
              >
                Not a duplicate
              </Button>
            )}
            <ButtonLink href={`/care/referrals/${r.id}`}>Open the referral</ButtonLink>
          </div>
        </Empty>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
          <section className="overflow-hidden rounded-card border border-border bg-surface">
            {[
              { label: "Likely the same person", list: strong, look: "text-over" },
              { label: "Weak matches", list: weak, look: "text-ink-500" },
            ]
              .filter((g) => g.list.length)
              .map((g) => (
                <div key={g.label}>
                  <h2 className={cn("bg-sunken px-5 py-3 label-caps", g.look)}>
                    {g.label} · {g.list.length}
                  </h2>
                  {g.list.map((m) => (
                    <button
                      key={keyOf(m)}
                      type="button"
                      aria-current={m === open}
                      onClick={() => setPicked(keyOf(m))}
                      className={cn(
                        "block w-full cursor-pointer border-t border-l-4 border-t-border px-4 py-3 text-left",
                        m === open
                          ? "border-l-accent-fill bg-accent-tint"
                          : "border-l-transparent hover:bg-sunken",
                      )}
                    >
                      <span className="block text-body font-semibold text-ink-900">{m.name}</span>
                      <span className="block text-small text-ink-500">{kindOf(m)}</span>
                      <span className="block text-small text-ink-700">Same {m.why.join(", ")}</span>
                    </button>
                  ))}
                </div>
              ))}
          </section>
          <Compare key={keyOf(open)} state={state} r={r} m={open} />
        </div>
      )}
    </div>
  );
}

type Way = "add" | "separate" | "not-same";

function Compare({ state, r, m }: { state: FlowState; r: Referral; m: Match }) {
  const router = useRouter();
  const rows = compareRows(r, m);
  const [take, setTake] = useState<Set<string>>(new Set());
  const [way, setWay] = useState<Way>(m.strong ? "add" : "not-same");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const ex = m.kind === "referral" ? m.referral : null;
  const count = (x: RowResult) => rows.filter((row) => row.result === x).length;
  const settled = r.stage !== "needs-review" && r.stage !== "needs-info";

  const choose = (key: string, incoming: boolean) =>
    setTake((t) => {
      const next = new Set(t);
      if (incoming) next.add(key);
      else next.delete(key);
      return next;
    });

  const confirm = async () => {
    setBusy(true);
    const type =
      way === "add"
        ? "referral.merge"
        : way === "separate"
          ? "referral.separate"
          : "referral.notSame";
    const done = await act({ type, id: r.id, target: keyOf(m), take: [...take], reason });
    setBusy(false);
    if (!done) return;
    if (way === "add" && ex) return router.push(`/care/referrals/${ex.id}`);
    const now = done.state.referrals.find((x) => x.id === r.id);
    if (!now || !matchesFor(done.state, now).some((x) => x.strong))
      router.push(`/care/referrals/${r.id}`);
  };

  const ways: { id: Way; title: string; sub: string; recommended?: boolean }[] = [
    {
      id: "add",
      title: ex ? "Add to the existing referral" : "Add to the existing patient",
      sub: ex
        ? `One referral, ${ex.id}, with everything from both.`
        : `${r.id} becomes a new request for ${m.name}, not a new patient.`,
      recommended: m.strong,
    },
    {
      id: "separate",
      title: "Keep as a separate referral",
      sub: "The same person, but this one is handled on its own.",
    },
    {
      id: "not-same",
      title: "Not the same person",
      sub: "Remembered, so this match isn't suggested again.",
      recommended: !m.strong,
    },
  ];

  return (
    <div className="rounded-card border border-border bg-surface">
      <Step
        n={1}
        title="Compare"
        aside={
          <span className="flex flex-wrap gap-2">
            <Tag tone="healthy">{count("Same")} same</Tag>
            {count("Fills a gap") > 0 && (
              <Tag tone="available">{count("Fills a gap")} fill a gap</Tag>
            )}
            {count("Different") > 0 && <Tag tone="watch">{count("Different")} different</Tag>}
          </span>
        }
      >
        <div className="overflow-x-auto rounded-card border border-border">
          <table className="w-full min-w-180 border-collapse text-small">
            <thead>
              <tr>
                <th className={th}>Detail</th>
                <th className={th}>
                  New · {r.id} · {dayShort(r.receivedD)}
                </th>
                <th className={th}>{kindOf(m)}</th>
                <th className={th}>Result</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Row
                  key={row.key}
                  row={row}
                  pick={
                    ex && way === "add" && row.result === "Different" ? take.has(row.key) : null
                  }
                  onPick={(incoming) => choose(row.key, incoming)}
                />
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-small text-ink-500">
          {ex && way === "add" && count("Different") > 0
            ? "Where they differ, pick which to keep. The other one is written in Activity. "
            : ""}
          All documents from both are kept.
        </p>
      </Step>

      <Step n={2} title="Decide">
        <div role="radiogroup" aria-label="Decision" className="grid gap-3 lg:grid-cols-3">
          {ways.map((w) => (
            <button
              key={w.id}
              type="button"
              role="radio"
              aria-checked={way === w.id}
              disabled={w.id === "add" && settled}
              onClick={() => setWay(w.id)}
              className={cn(
                "cursor-pointer rounded-card border p-4 text-left disabled:cursor-not-allowed disabled:opacity-60",
                way === w.id
                  ? "border-accent-fill bg-accent-tint"
                  : "border-border-strong hover:bg-sunken",
              )}
            >
              <span className="flex flex-wrap items-center gap-2 text-body font-semibold text-ink-900">
                {w.title}
                {w.recommended && <Tag tone="healthy">Recommended</Tag>}
              </span>
              <span className="mt-1 block text-small text-ink-700">{w.sub}</span>
            </button>
          ))}
        </div>
        {way === "separate" && (
          <label className="mt-4 block text-caption font-semibold text-ink-700">
            Why does it stay separate?
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="For example: a different funding program with its own approval"
              className={cn(inputClass, "mt-1 h-auto py-2 font-normal")}
            />
          </label>
        )}
      </Step>

      <Step
        n={3}
        title="After you confirm"
        aside={
          <Button
            variant="primary"
            loading={busy}
            disabled={way === "separate" && !reason.trim()}
            onClick={() => void confirm()}
          >
            {way === "add"
              ? ex
                ? `Add to ${ex.id}`
                : `Add to ${m.name}`
              : way === "separate"
                ? "Keep separate"
                : "Not the same person"}
          </Button>
        }
      >
        <After items={outcome(r, m, way, state)} />
      </Step>
    </div>
  );
}

function outcome(r: Referral, m: Match, way: Way, state: FlowState) {
  const names = (list: Referral["services"]) => list.map((x) => SERVICE_NAME[x.discipline]);
  if (way !== "add" || m.kind !== "referral")
    return [
      {
        icon: ListChecks,
        text:
          way === "add"
            ? `${r.id} joins ${m.name}'s record as a new request`
            : `${r.id} and ${m.kind === "referral" ? m.id : m.name} stay apart`,
      },
      {
        icon: MoveRight,
        text: r.stage === "needs-info" ? "Stays in Needs info" : "Carries on in Needs review",
      },
      { icon: FileText, text: "Its documents stay with it" },
      { icon: Bell, text: "The decision is written in Activity. No one is messaged." },
    ];
  const ex = m.referral;
  const all = [...new Set([...names(ex.services), ...names(r.services)])];
  const adds = all.length > ex.services.length;
  const docs = ex.documents.length + r.documents.length;
  const owner = state.referrals.find((x) => x.id === ex.id)?.owner;
  return [
    { icon: ListChecks, text: `${ex.id} asks for ${all.join(" and ") || "no therapy yet"}` },
    { icon: FileText, text: `${docs} document${docs === 1 ? "" : "s"}, all kept` },
    {
      icon: MoveRight,
      text:
        ex.stage === "needs-info"
          ? "Moves to Needs review if this fills what was missing"
          : adds
            ? "Goes to Needs review for the new therapy"
            : "Stays where it is",
    },
    {
      icon: Bell,
      text: `${owner ?? "The next owner"} sees it in Activity. Later messages go to ${ex.referrer.name || "the referrer"}.`,
    },
  ];
}

function Row({
  row,
  pick,
  onPick,
}: {
  row: CompareRow;
  /** True when the new value is chosen; null when there is nothing to choose. */
  pick: boolean | null;
  onPick: (incoming: boolean) => void;
}) {
  const cell = (value: string, incoming: boolean) => {
    if (!value) return <span className="text-ink-400">Not given</span>;
    if (pick === null) return <span className="text-ink-900">{value}</span>;
    return (
      <label className="flex cursor-pointer items-start gap-2 text-ink-900">
        <input
          type="radio"
          name={`keep-${row.key}`}
          checked={pick === incoming}
          onChange={() => onPick(incoming)}
          className="mt-0.5 size-4 flex-none accent-accent-fill"
        />
        <span className={cn(pick === incoming && "font-semibold")}>{value}</span>
      </label>
    );
  };
  return (
    <tr className={cn("border-t border-border", row.result === "Different" && "bg-watch-bg/40")}>
      <td className={cn(td, "min-w-36 py-3 font-semibold text-ink-700")}>{row.label}</td>
      <td className={cn(td, "py-3")}>{cell(row.incoming, true)}</td>
      <td className={cn(td, "py-3")}>{cell(row.existing, false)}</td>
      <td className={cn(td, "py-3")}>
        <Tag tone={resultTone[row.result]}>{row.result}</Tag>
      </td>
    </tr>
  );
}
