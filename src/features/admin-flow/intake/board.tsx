"use client";

import {
  CalendarClock,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  CircleX,
  ClipboardCheck,
  Clock,
  Hourglass,
  Inbox,
  Mail,
  UserRoundSearch,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useRowLink } from "@/components/ui/row-link";
import { SearchField } from "@/components/ui/search-field";
import { fits, MultiSelect } from "@/components/ui/multi-select";
import { SortTh, useSort } from "@/components/ui/sort";
import { TablePager, usePaged } from "@/components/ui/table-pager";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { referralWait, therapistOf } from "@/lib/admin-flow/derive";
import { clock, dayShort } from "@/lib/admin-flow/time";
import {
  DISCIPLINES,
  PROGRAMS,
  SERVICE_NAME,
  type Discipline,
  type FlowState,
  type Program,
} from "@/lib/admin-flow/types";
import { PendingIntake } from "@/features/live/intake/pending-intake";
import { TellThem, waitingToHear } from "../tell-them";
import { FlowProgram, StageCard, td, th, type CardTone } from "../ui";
import { stageTone } from "./decide";
import {
  aboutOf,
  finds,
  nameOf,
  PATH,
  peopleIn,
  stageCount,
  stageName,
  STAGES,
  START,
  type Person,
  type Space,
  type StageId,
} from "./list";

/** What a workspace opens on: its counts, then a plain list. Nobody's problems show until opened. */
export function Board({
  state,
  space,
  stage,
  toFinish,
  onStage,
}: {
  state: FlowState;
  space: Space;
  stage: StageId;
  /** Undefined until the list has loaded. */
  toFinish: number | undefined;
  onStage: (stage: StageId) => void;
}) {
  const telling = waitingToHear(state);
  const turnedDown = state.referrals.filter(
    (r) => r.stage === "ready" && r.pastOffers?.at(-1)?.outcome === "declined",
  ).length;
  const cards: { id: StageId; icon: LucideIcon; sub: string; tone: CardTone }[] =
    space === "intake"
      ? [
          { id: "needs-review", icon: Inbox, sub: "ready for a decision", tone: "available" },
          { id: "needs-info", icon: CircleHelp, sub: "waiting on an answer", tone: "watch" },
          { id: "to-check", icon: Mail, sub: "emails and faxes", tone: "available" },
          { id: "waitlisted", icon: Hourglass, sub: "for a place", tone: "neutral" },
          { id: "finish", icon: ClipboardCheck, sub: "before their visit", tone: "watch" },
          {
            id: "declined",
            icon: CircleX,
            sub: telling.length ? `${telling.length} to tell` : "all told",
            tone: "neutral",
          },
        ]
      : [
          {
            id: "ready",
            icon: UserRoundSearch,
            sub: turnedDown ? `${turnedDown} turned down once` : "approved, no offer yet",
            tone: "available",
          },
          { id: "offered", icon: Clock, sub: "offered to a therapist", tone: "watch" },
          { id: "late", icon: CalendarClock, sub: "past the answer time", tone: "over" },
          { id: "matched", icon: CircleCheck, sub: "a therapist said yes", tone: "healthy" },
        ];
  return (
    <div className="space-y-5">
      <div
        className={cn(
          "grid grid-cols-2 gap-3",
          space === "intake" ? "lg:grid-cols-3 xl:grid-cols-6" : "lg:grid-cols-4",
        )}
      >
        {cards.map((c) => (
          <StageCard
            key={c.id}
            icon={c.icon}
            label={STAGES.find((s) => s.id === c.id)?.label}
            value={c.id === "finish" ? (toFinish ?? "…") : stageCount(state, c.id)}
            sub={c.sub}
            tone={c.tone}
            active={stage === c.id}
            onClick={() => onStage(stage === c.id ? START[space] : c.id)}
          />
        ))}
      </div>
      {stage === "declined" && <TellThem referrals={telling} />}
      {stage === "finish" ? (
        <PendingIntake />
      ) : (
        <People key={stage} state={state} space={space} stage={stage} onStage={onStage} />
      )}
    </div>
  );
}

function People({
  state,
  space,
  stage,
  onStage,
}: {
  state: FlowState;
  space: Space;
  stage: StageId;
  onStage: (stage: StageId) => void;
}) {
  const [query, setQuery] = useState("");
  const [program, setProgram] = useState<Program[]>([]);
  const [service, setService] = useState<Discipline[]>([]);
  const sort = useSort();
  const here = STAGES.find((s) => s.id === stage);
  const all = peopleIn(state, stage);
  const found = all.filter(
    (p) =>
      finds(p, query) &&
      fits(program, p.r?.program) &&
      (!service.length || !!p.r?.services.some((s) => service.includes(s.discipline))),
  );
  const matching = space === "matching";
  const rows = sort.apply(found, {
    patient: nameOf,
    program: (p) => p.r?.program,
    services: (p) => p.r?.services.map((s) => SERVICE_NAME[s.discipline]).join(", "),
    by: (p) =>
      matching ? therapistOf(state, p.r?.offer?.therapistId)?.name : (p.r?.channel ?? p.e?.via),
    date: (p) => (matching ? p.r?.offer?.answerByD : (p.r?.receivedD ?? p.e?.receivedD)),
    status: (p) => (p.r ? stageName(p.r) : "To check"),
  });
  const paged = usePaged(rows, 25);
  const rowLink = useRowLink();
  const narrowed = !!query.trim() || program.length > 0 || service.length > 0;
  const from = stage === START[space] ? "" : `&stage=${stage}`;
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <h2 className="text-section font-semibold text-ink-900">
          {here?.label} <span className="font-medium text-ink-500">{all.length}</span>
        </h2>
        {stage !== START[space] && (
          <button
            type="button"
            className="cursor-pointer text-small font-semibold text-accent"
            onClick={() => onStage(START[space])}
          >
            Show everyone waiting
          </button>
        )}
        <div className="ml-auto flex flex-wrap gap-2 max-sm:w-full">
          <SearchField
            label={`Search ${here?.label.toLowerCase()}`}
            placeholder="Name, number or phone"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              paged.reset();
            }}
            className="max-sm:w-full"
          />
          <MultiSelect
            aria-label="Program"
            className="sm:w-40!"
            value={program}
            onChange={(v) => {
              setProgram(v);
              paged.reset();
            }}
          >
            <option value="">Every program</option>
            {PROGRAMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </MultiSelect>
          <MultiSelect
            aria-label="Service"
            className="sm:w-44!"
            value={service}
            onChange={(v) => {
              setService(v);
              paged.reset();
            }}
          >
            <option value="">Every service</option>
            {DISCIPLINES.map((d) => (
              <option key={d} value={d}>
                {SERVICE_NAME[d]}
              </option>
            ))}
          </MultiSelect>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="border-t border-border px-5 py-12 text-center text-body text-ink-500">
          {narrowed ? "Nobody matches that." : here?.empty}
        </p>
      ) : (
        <>
          <table className="w-full border-t border-border text-small">
            <thead>
              <tr>
                <SortTh sort={sort} id="patient" className={cn(th, "pl-5")}>
                  Patient
                </SortTh>
                <SortTh sort={sort} id="program" className={cn(th, "max-lg:hidden")}>
                  Program
                </SortTh>
                <SortTh sort={sort} id="services" className={cn(th, "max-md:hidden")}>
                  Services
                </SortTh>
                <SortTh sort={sort} id="by" className={cn(th, "max-xl:hidden")}>
                  {matching ? "Therapist" : "Came by"}
                </SortTh>
                <SortTh sort={sort} id="date" className={cn(th, "max-md:hidden")}>
                  {matching ? "Answer by" : "Received"}
                </SortTh>
                <SortTh sort={sort} id="status" className={th}>
                  Status
                </SortTh>
                <th className={cn(th, "w-10 pr-5")}>
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paged.rows.map((p) => {
                const href = `${PATH[space]}?who=${encodeURIComponent(p.id)}${from}`;
                return (
                  <tr key={p.id} className="cursor-pointer hover:bg-sunken" {...rowLink(href)}>
                    <td className="py-3 pr-4 pl-5 align-middle">
                      <Link href={href} className="font-semibold text-ink-900">
                        {nameOf(p)}
                      </Link>
                      <span className="block text-caption text-ink-500">{aboutOf(p)}</span>
                    </td>
                    <Cells state={state} p={p} matching={matching} />
                    <td className="py-3 pr-5 text-right">
                      <ChevronRight className="ml-auto size-4 text-ink-500" aria-hidden="true" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length > 10 && (
            <TablePager
              {...paged.pager}
              noun="people"
              className="border-t border-border px-5! py-3"
            />
          )}
        </>
      )}
    </section>
  );
}

function Cells({ state, p, matching }: { state: FlowState; p: Person; matching: boolean }) {
  const cell = cn(td, "py-3!");
  const { r, e } = p;
  if (!r)
    return (
      <>
        <td className={cn(cell, "max-lg:hidden")}>To confirm</td>
        <td className={cn(cell, "max-md:hidden")}>To confirm</td>
        <td className={cn(cell, "max-xl:hidden")}>{e?.via}</td>
        <td className={cn(cell, "whitespace-nowrap max-md:hidden")}>
          {e && `${dayShort(e.receivedD)} · ${clock(e.receivedMin)}`}
        </td>
        <td className={cell}>
          <Tag tone="available">To check</Tag>
        </td>
      </>
    );
  const days = referralWait(r);
  const undecided = r.stage === "needs-review" || r.stage === "needs-info";
  return (
    <>
      <td className={cn(cell, "max-lg:hidden")}>
        <FlowProgram program={r.program} />
      </td>
      <td className={cn(cell, "text-ink-700 max-md:hidden")}>
        {r.services.map((s) => SERVICE_NAME[s.discipline]).join(", ") || "Not chosen"}
      </td>
      <td className={cn(cell, "whitespace-nowrap text-ink-700 max-xl:hidden")}>
        {matching ? (therapistOf(state, r.offer?.therapistId)?.name ?? "Not chosen") : r.channel}
      </td>
      <td className={cn(cell, "whitespace-nowrap text-ink-700 max-md:hidden")}>
        {matching ? (
          r.offer?.status === "waiting" || r.offer?.status === "suggested" ? (
            `${dayShort(r.offer.answerByD)} · ${clock(r.offer.answerByMin)}`
          ) : (
            <span className="text-ink-500">No offer out</span>
          )
        ) : (
          <>
            {dayShort(r.receivedD)}
            {undecided && days > 0 && (
              <span className="block text-caption text-ink-500">
                {days} business day{days === 1 ? "" : "s"} ago
              </span>
            )}
          </>
        )}
      </td>
      <td className={cell}>
        <Tag tone={stageTone[r.stage]}>{stageName(r)}</Tag>
      </td>
    </>
  );
}
