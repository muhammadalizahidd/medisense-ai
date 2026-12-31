"use client";

import {
  ChevronDown,
  ClipboardList,
  Diamond,
  FilePen,
  Search,
  ShieldCheck,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { TintCard, type TintTone } from "@/components/ui/kpi-card";
import { ProgramTag, SettingTag } from "@/components/ui/care-tags";
import { Avatar } from "@/components/ui/premium";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { useNow, useResource } from "@/lib/live/client";
import {
  kindLabel,
  type DocOption,
  type DocRow,
  type DocStatus,
  type NoteKind,
  type noteTypes,
} from "@/lib/live/docs";
import { programChoices } from "@/lib/live/program";
import { EmptyNote, ErrorNote, Skeleton } from "./bits";
import { NewNote } from "./doc-queue";
import { KindIcon, kindLook } from "./notes-kind";
import { NotesRail } from "./notes-rail";

const BASE = "/therapist/documentation";
const DAY = 86_400_000;
const bne = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", ...o }).format(new Date(iso));

type Show = "todo" | "late" | "ai" | "supervisor" | "signed" | "all";
type NewType = (typeof noteTypes)[number];

const isSigned = (r: DocRow) => r.status === "Signed" || r.status === "Addendum";
const isOpen = (r: DocRow) => !isSigned(r);
const isTodo = (r: DocRow) => isOpen(r) && r.status !== "Awaiting Co-sign";
/** Reports and reviews end in a report to sign rather than a draft to check. */
const reportKind = (k: NoteKind) => k === "assessment" || k === "review" || k === "discharge";

const isAiDraft = (r: DocRow) =>
  r.status === "AI Draft" || (r.status === "Needs Review" && r.aiUsed && reportKind(r.kind));

type Look = { label: string; tone: string; action: string; ai?: boolean };
const pill = "inline-flex h-6 items-center gap-1 rounded-tag px-2.5 text-caption font-semibold";
const quiet = "bg-tag-neutral text-ink-700";
const amber = "bg-watch-bg text-watch";

/** Each stage in plain words, with the one thing to do next. */
function lookOf(r: DocRow): Look {
  const s: DocStatus = r.status;
  if (s === "AI Draft")
    return {
      label: "AI draft ready",
      tone: "bg-healthy-bg text-healthy",
      action: "Check draft",
      ai: true,
    };
  if (s === "Needs Review")
    return reportKind(r.kind)
      ? { label: "Report to sign", tone: amber, action: "Finish" }
      : { label: "Needs your review", tone: "bg-available-bg text-available", action: "Review" };
  if (s === "Awaiting Co-sign")
    return { label: "With supervisor", tone: "bg-available-bg text-available", action: "View" };
  if (isSigned(r))
    return {
      label: s === "Addendum" ? "Signed, with addendum" : "Signed",
      tone: "bg-healthy-bg text-healthy",
      action: "View",
    };
  if (s === "Editing") return { label: "Draft", tone: amber, action: "Continue" };
  return r.kind === "contact"
    ? { label: "Not started", tone: quiet, action: "Write" }
    : { label: "Started", tone: quiet, action: "Continue" };
}

/** The therapist's notes: what to write or sign first, then what's with the supervisor and signed. */
export function NotesPage() {
  const router = useRouter();
  const { data, error, loading, reload } = useResource<{ rows: DocRow[]; options: DocOption[] }>(
    "/api/care/documentation",
    (e) => e.type === "care",
  );
  const now = useNow();
  const params = useSearchParams();
  // Clinical's "Late notes" links here with that view chosen.
  const [show, setShow] = useState<Show>(params.get("show") === "late" ? "late" : "todo");
  const [query, setQuery] = useState("");
  // Today's "Notes to write" rows link here with the type chosen.
  const asked = params.get("type");
  const [kind, setKind] = useState<"" | NoteKind>(
    asked && asked in kindLabel ? (asked as NoteKind) : "",
  );
  const [program, setProgram] = useState("");
  const [creating, setCreating] = useState<NewType | null>(null);

  const stats = useMemo(() => {
    const rows = data?.rows ?? [];
    const todo = rows.filter(isTodo);
    const oldest = [...todo].sort(
      (a, b) => Date.parse(a.encounterAt) - Date.parse(b.encounterAt),
    )[0];
    const signedMonth = rows.filter(
      (r) =>
        isSigned(r) && now !== null && now - Date.parse(r.signedAt ?? r.encounterAt) < 30 * DAY,
    );
    const lastSigned = [...signedMonth].sort(
      (a, b) => Date.parse(b.signedAt ?? b.encounterAt) - Date.parse(a.signedAt ?? a.encounterAt),
    )[0];
    const byKind = Object.fromEntries(
      (Object.keys(kindLabel) as NoteKind[]).map((k) => [
        k,
        todo.filter((r) => r.kind === k).length,
      ]),
    ) as Record<NoteKind, number>;
    return {
      todo,
      oldest,
      late: todo.filter((r) => r.lateDays > 0),
      ai: rows.filter(isAiDraft),
      reports: todo.filter((r) => reportKind(r.kind) && r.kind !== "review"),
      supervisor: rows.filter((r) => r.status === "Awaiting Co-sign"),
      signedMonth,
      lastSigned,
      signed: rows.filter(isSigned),
      draftable: todo.filter((r) => r.status === "Capturing" || r.status === "Editing"),
      byKind,
    };
  }, [data, now]);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data || now === null) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <Skeleton className="h-16" />
        <Skeleton className="h-56" />
        <Skeleton className="h-[520px]" />
      </div>
    );
  }

  const q = query.trim().toLowerCase();
  const shown = data.rows
    .filter((r) =>
      show === "todo"
        ? isTodo(r)
        : show === "late"
          ? isTodo(r) && r.lateDays > 0
          : show === "ai"
            ? isAiDraft(r)
            : show === "supervisor"
              ? r.status === "Awaiting Co-sign"
              : show === "signed"
                ? isSigned(r)
                : true,
    )
    .filter((r) => !kind || r.kind === kind)
    .filter((r) => !program || r.program === program)
    .filter((r) => !q || `${r.participant} ${r.participantId} ${r.ref}`.toLowerCase().includes(q))
    .sort((a, b) =>
      isOpen(a) && isOpen(b)
        ? Date.parse(a.encounterAt) - Date.parse(b.encounterAt)
        : Date.parse(b.encounterAt) - Date.parse(a.encounterAt),
    );

  const groups: [string, string, DocRow[]][] = [
    [
      "late",
      "Late · more than 2 business days after the visit",
      shown.filter((r) => isTodo(r) && r.lateDays > 0),
    ],
    ["soon", "Due soon", shown.filter((r) => isTodo(r) && r.lateDays === 0)],
    ["supervisor", "With supervisor", shown.filter((r) => r.status === "Awaiting Co-sign")],
    ["signed", "Signed", shown.filter(isSigned)],
  ];

  const open = (r: DocRow) => router.push(r.href ?? `${BASE}/${r.id}`);
  const n = (list: unknown[]) => list.length;
  const { oldest, lastSigned } = stats;

  return (
    <>
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <PageTitle className="text-title font-bold text-ink-900">Notes</PageTitle>
            <p className="mt-1 text-small text-ink-500">
              Write, check and sign your notes · due within 2 business days of the visit
            </p>
          </div>
          <NewNoteMenu onPick={setCreating} />
        </header>
        <div className="kpi-row">
          <NoteCard
            tone="note"
            icon={FilePen}
            title="To finish"
            value={n(stats.todo)}
            caption={`${n(stats.late)} late · ${n(stats.todo) - n(stats.late)} due soon`}
            next={
              oldest
                ? `Oldest: ${oldest.participant} · ${bne(oldest.encounterAt, { day: "numeric", month: "short" })}`
                : "Nothing waiting"
            }
            action="Start with the oldest"
            onClick={() => {
              setShow("todo");
              if (oldest) open(oldest);
            }}
          />
          <NoteCard
            tone="session"
            icon={Diamond}
            title="AI drafts ready"
            value={n(stats.ai)}
            caption="to check and sign"
            next={
              stats.ai
                .slice(0, 3)
                .map(
                  (r) =>
                    `${r.participant.split(" ")[0]} · ${bne(r.encounterAt, { day: "numeric", month: "short" })}`,
                )
                .join(", ") || "No drafts waiting"
            }
            action="Check drafts"
            onClick={() => setShow("ai")}
            aiOnly
          />
          <NoteCard
            tone="assessment"
            icon={ClipboardList}
            title="Assessment reports"
            value={n(stats.reports)}
            caption="to finish and sign"
            next={
              stats.reports
                .slice(0, 2)
                .map((r) => r.participant)
                .join(" · ") || "None waiting"
            }
            action="Open reports"
            onClick={() => {
              setShow("todo");
              setKind("assessment");
            }}
          />
          <NoteCard
            tone="telehealth"
            icon={ShieldCheck}
            title="Signed this month"
            value={n(stats.signedMonth)}
            caption="read only"
            next={
              lastSigned
                ? `Last: ${lastSigned.participant} · ${bne(lastSigned.signedAt ?? lastSigned.encounterAt, { weekday: "short", day: "numeric", month: "short" })}`
                : "None yet this month"
            }
            action="Open signed"
            onClick={() => setShow("signed")}
          />
        </div>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="flex min-w-0 flex-col gap-3" aria-label="Notes list">
            <div className="flex flex-wrap items-center gap-3">
              <Segmented<Show>
                label="Show"
                value={show}
                onChange={setShow}
                options={[
                  { id: "todo", label: `To finish ${n(stats.todo)}` },
                  { id: "late", label: `Late ${n(stats.late)}` },
                  { id: "ai", label: `AI draft ready ${n(stats.ai)}` },
                  { id: "supervisor", label: `With supervisor ${n(stats.supervisor)}` },
                  { id: "signed", label: "Signed" },
                  { id: "all", label: "All" },
                ]}
              />
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <label className="flex h-10 min-w-48 items-center gap-2 rounded-control border border-border-strong bg-surface px-3 focus-within:shadow-focus">
                  <Search className="size-4 text-ink-500" aria-hidden="true" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label="Search notes"
                    placeholder="Patient or MRN"
                    className="min-w-0 flex-1 bg-transparent text-small outline-none placeholder:text-ink-500"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setQuery("")}
                      className="cursor-pointer text-ink-500 hover:text-ink-900"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </label>
                <Select
                  chip
                  aria-label="Note type"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as "" | NoteKind)}
                >
                  <option value="">Note type</option>
                  {(Object.keys(kindLabel) as NoteKind[]).map((k) => (
                    <option key={k} value={k}>
                      {kindLabel[k]}
                    </option>
                  ))}
                </Select>
                <Select
                  chip
                  aria-label="Program"
                  value={program}
                  onChange={(e) => setProgram(e.target.value)}
                >
                  <option value="">Program</option>
                  {programChoices([]).map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="overflow-hidden rounded-card border border-border bg-surface">
              <div className="hidden grid-cols-[4.5rem_minmax(0,1.3fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto] gap-4 border-b border-border bg-sunken px-5 py-3 label-caps text-ink-500 md:grid">
                <span>Visit</span>
                <span>Patient</span>
                <span>Note</span>
                <span>Status</span>
                <span>Due</span>
                <span className="w-28" />
              </div>
              {shown.length === 0 ? (
                <div className="p-5">
                  <EmptyNote
                    title={
                      q
                        ? "No notes match."
                        : show === "todo"
                          ? "All your notes are signed."
                          : "No notes here yet."
                    }
                  >
                    {q ? "Try another name or MRN." : "New notes appear here after each visit."}
                  </EmptyNote>
                </div>
              ) : (
                groups
                  .filter(([, , rows]) => rows.length > 0)
                  .map(([id, title, rows]) => (
                    <section key={id} aria-label={title}>
                      <h2
                        className={cn(
                          "flex items-center justify-between gap-2 border-b border-border px-5 py-2.5 text-small font-semibold",
                          id === "late" ? "bg-over-bg text-over" : "bg-sunken text-ink-900",
                        )}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {id === "late" && <TriangleAlert className="size-4" aria-hidden="true" />}
                          {title}
                        </span>
                        <span className="text-small font-semibold">
                          {rows.length} note{rows.length === 1 ? "" : "s"}
                        </span>
                      </h2>
                      <ul className="divide-y divide-border">
                        {rows.map((r) => (
                          <NoteRow key={r.id} r={r} onOpen={() => open(r)} />
                        ))}
                      </ul>
                    </section>
                  ))
              )}
              <p className="flex flex-wrap justify-between gap-2 border-t border-border px-5 py-3.5 text-small text-ink-500">
                <span>{n(stats.todo)} notes to finish · oldest first</span>
                <span>
                  Signed notes are in the{" "}
                  <button
                    type="button"
                    onClick={() => setShow("signed")}
                    className="cursor-pointer font-semibold text-accent hover:underline"
                  >
                    Signed
                  </button>{" "}
                  tab · read only
                </span>
              </p>
            </div>
          </section>

          <NotesRail
            draftable={n(stats.draftable)}
            byKind={stats.byKind}
            onDraft={() => {
              const next = stats.draftable[0];
              if (next) open(next);
            }}
          />
        </div>
      </div>

      {creating && (
        <NewNote
          options={data.options}
          initialType={creating}
          onClose={() => setCreating(null)}
          onCreated={(id) => router.push(`${BASE}/${id}`)}
        />
      )}
    </>
  );
}

function NoteCard({
  aiOnly,
  ...props
}: {
  tone: TintTone;
  icon: LucideIcon;
  title: string;
  value: number;
  caption: string;
  next: string;
  action: string;
  onClick: () => void;
  aiOnly?: boolean;
}) {
  return (
    <div data-ai-only={aiOnly ? "" : undefined} className="contents">
      <TintCard {...props} />
    </div>
  );
}

/** A note not tied to a visit starts here; notes about a visit start from the visit or Today. */
function NewNoteMenu({ onPick }: { onPick: (t: NewType) => void }) {
  const items: { type: NewType; label: string; sub: string }[] = [
    { type: "Phone call note", label: "Contact note", sub: "Call, email or message" },
    { type: "Case conference note", label: "Case conference", sub: "Meeting about a patient" },
    { type: "Therapy session note", label: "Session note", sub: "Pick the visit it is about" },
  ];
  return (
    <details className="relative">
      <summary className="flex min-h-12 cursor-pointer list-none flex-col justify-center rounded-card border border-border bg-surface px-4 py-2 text-left hover:bg-sunken">
        <span className="inline-flex items-center gap-1 text-small font-bold text-ink-900">
          New note <ChevronDown className="size-3.5" aria-hidden="true" />
        </span>
        <span className="text-caption text-ink-500">contact · case conference</span>
      </summary>
      <div className="absolute right-0 z-20 mt-1 flex w-64 flex-col rounded-card border border-border bg-surface p-1 shadow-overlay">
        {items.map((i) => (
          <button
            key={i.type}
            type="button"
            className="cursor-pointer rounded-control px-3 py-2 text-left hover:bg-sunken"
            onClick={(e) => {
              e.currentTarget.closest("details")?.removeAttribute("open");
              onPick(i.type);
            }}
          >
            <span className="block text-small font-semibold text-ink-900">{i.label}</span>
            <span className="block text-caption text-ink-500">{i.sub}</span>
          </button>
        ))}
      </div>
    </details>
  );
}

function NoteRow({ r, onOpen }: { r: DocRow; onOpen: () => void }) {
  const s = lookOf(r);
  const late = isOpen(r) && r.lateDays > 0;
  return (
    <li>
      <div
        role="link"
        tabIndex={0}
        aria-label={`Open the note for ${r.participant}`}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter") onOpen();
        }}
        className="group grid cursor-pointer grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors duration-(--duration-fast) hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none md:grid-cols-[4.5rem_minmax(0,1.3fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto]"
      >
        <span
          className={cn(
            "flex h-[4.5rem] w-[4.5rem] flex-none flex-col items-center justify-center rounded-control border",
            late ? "border-over bg-over-bg" : "border-border bg-surface",
          )}
        >
          <span className={cn("text-label font-semibold", late ? "text-over" : "text-ink-500")}>
            {bne(r.encounterAt, { weekday: "short" })}
          </span>
          <span className="type-display text-h2 leading-none text-ink-900">
            {bne(r.encounterAt, { day: "numeric" })}
          </span>
          <span className="text-label text-ink-500">{bne(r.encounterAt, { month: "short" })}</span>
        </span>

        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={r.participant} kind="patient" size={40} />
          <div className="min-w-0">
            <p className="truncate text-section font-semibold text-ink-900">{r.participant}</p>
            <ProgramTag program={r.program} className="mt-1" />
          </div>
        </div>

        <div className="col-span-3 flex min-w-0 flex-col items-start gap-1 md:col-span-1">
          <span className={cn(pill, "h-7 gap-1.5 text-small", kindLook[r.kind].tone)}>
            <KindIcon kind={r.kind} />
            {kindLabel[r.kind]}
          </span>
          <span className="flex flex-wrap items-center gap-1.5 text-small text-ink-500">
            {r.sessionNo && r.sessionOf
              ? `Session ${r.sessionNo} of ${r.sessionOf} ·`
              : r.kind === "assessment"
                ? "Initial assessment ·"
                : null}
            <SettingTag mode={r.mode} />
          </span>
        </div>

        <div className="col-span-3 flex flex-wrap items-center gap-1.5 md:col-span-1">
          <span className={cn(pill, s.tone)}>
            {s.ai && <Diamond className="size-3" aria-hidden="true" />}
            {s.label}
          </span>
          {r.wordsToCheck > 0 ? (
            <span className={cn(pill, "bg-over-bg text-over")}>
              {r.wordsToCheck} word{r.wordsToCheck === 1 ? "" : "s"} to check
            </span>
          ) : r.warnings > 0 ? (
            <span className={cn(pill, "bg-available-bg text-available")}>Needs your review</span>
          ) : null}
        </div>

        <p
          className={cn(
            "col-span-2 text-small md:col-span-1",
            late ? "font-semibold text-over" : "text-ink-700",
          )}
        >
          {isSigned(r)
            ? `Signed ${bne(r.signedAt ?? r.encounterAt, { weekday: "short", day: "numeric", month: "short" })}`
            : late
              ? `${r.lateDays} day${r.lateDays === 1 ? "" : "s"} late`
              : `Due ${bne(r.dueAt, { weekday: "short", day: "numeric", month: "short" })}`}
        </p>

        <span
          className={cn(
            "inline-flex h-9 min-w-24 items-center justify-center gap-1.5 justify-self-end rounded-control px-4 text-small font-bold",
            isTodo(r)
              ? "bg-accent-fill text-on-accent group-hover:bg-accent-fill-hover"
              : "border border-border-strong bg-surface text-ink-900",
          )}
        >
          {s.ai && <Diamond className="size-3.5" aria-hidden="true" />}
          {s.action}
        </span>
      </div>
    </li>
  );
}
