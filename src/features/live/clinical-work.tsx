"use client";

import { ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Sheet } from "@/components/ui/sheet";
import { TabPanel, Tabs, useTab } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import type { AssessRow } from "@/lib/live/assess";
import { api, useNow, useResource } from "@/lib/live/client";
import { needsOutcome, type TaskRow } from "@/lib/live/coord";
import type { SessionRow } from "@/lib/live/sessions";
import { cn } from "@/lib/cn";
import { ErrorNote, Skeleton } from "./bits";
import { NewTask, type Options } from "./coord-hub";
import { TextArea } from "./form-bits";
import { BookVisitPanel } from "./quick-book";
import { DAY, FilterPill, PersonBadge, dayStart, fmt, keyOf } from "./schedule-calendar";

/*
 * Clinical work: every assessment, session and follow-up in one place, each list led by what
 * needs doing. The rows come from the same lists as their own pages, so the rules that decide
 * what may be done stay on the server; this page only sorts, filters and links.
 */

const tabs = [
  { id: "assessments", label: "Assessments" },
  { id: "sessions", label: "Sessions" },
  { id: "follow-ups", label: "Tasks" },
] as const;
type TabId = (typeof tabs)[number]["id"];

export function ClinicalWork() {
  const [tab, setTab] = useTab(tabs, "sessions");
  const [booking, setBooking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [exports, setExports] = useState<Partial<Record<TabId, ExportRows>>>({});
  const exportRows = exports[tab];
  const keep = (id: TabId) => (rows: ExportRows) => setExports((x) => ({ ...x, [id]: rows }));
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle className="text-h1-compact font-bold tracking-tight text-ink-900">
          Clinical work
        </PageTitle>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={!exportRows?.rows.length}
            onClick={() => exportRows && download(exportRows.name, exportRows.rows)}
          >
            Export
          </Button>
          {tab === "follow-ups" ? (
            <Button variant="primary" onClick={() => setAdding(true)}>
              + Add follow-up
            </Button>
          ) : (
            <Button variant="primary" onClick={() => setBooking(true)}>
              {tab === "assessments" ? "+ Book an assessment" : "+ Book a session"}
            </Button>
          )}
        </div>
      </header>
      <Tabs label="Clinical work" tabs={tabs} value={tab} onChange={setTab} sticky={false} />
      <TabPanel id="assessments" value={tab}>
        <AssessmentsList onExport={keep("assessments")} />
      </TabPanel>
      <TabPanel id="sessions" value={tab}>
        <SessionsList onExport={keep("sessions")} />
      </TabPanel>
      <TabPanel id="follow-ups" value={tab}>
        <FollowUpsList
          adding={adding}
          onAdded={() => setAdding(false)}
          onExport={keep("follow-ups")}
        />
      </TabPanel>
      {booking && (
        <Sheet
          title={tab === "assessments" ? "Book an assessment" : "Book a session"}
          description="Book for an existing patient, or add someone new and book them in one go."
          onClose={() => setBooking(false)}
          size="lg"
          fluid
        >
          <BookVisitPanel onDone={() => setBooking(false)} />
        </Sheet>
      )}
    </>
  );
}

type ExportRows = { name: string; rows: string[][] };
type Exporter = (rows: ExportRows) => void;

/* ------------------------------------------------------------------ shared parts */

/** Therapy colours: a dot beside the therapy name, the same everywhere on this page. */
const THERAPY_DOT: Record<string, string> = {
  "Occupational Therapy": "bg-healthy-dot",
  "Speech Pathology": "bg-kind-blue",
  Physiotherapy: "bg-kind-orange",
  Psychology: "bg-kind-violet",
  "Exercise Physiology": "bg-kind-teal",
  Nursing: "bg-series-3",
  "Trauma Therapy": "bg-ink-500",
  Dietetics: "bg-series-2",
  Podiatry: "bg-over-dot",
};
const THERAPY_ORDER = Object.keys(THERAPY_DOT);

export const therapyShort = (d: string) =>
  ({
    "Occupational Therapy": "OT",
    "Speech Pathology": "Speech",
    Physiotherapy: "Physio",
    "Exercise Physiology": "Exercise Phys",
    "Trauma Therapy": "Trauma",
  })[d] ?? d;

function Therapy({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-small font-semibold text-ink-900">
      <span
        aria-hidden="true"
        className={cn("size-2 flex-none rounded-full", THERAPY_DOT[name] ?? "bg-ink-500")}
      />
      {therapyShort(name)}
    </span>
  );
}

/** Where care happens, in the words people use. */
const SETTINGS = [
  { id: "Home", label: "Home visit", icon: "🏠" },
  { id: "Telehealth", label: "Telehealth", icon: "💻" },
  { id: "School", label: "School", icon: "🏫" },
  { id: "Daycare", label: "Daycare", icon: "🧸" },
  { id: "Day Program", label: "Day Program", icon: "🏢" },
  { id: "Community", label: "Community", icon: "📍" },
] as const;
type SettingId = (typeof SETTINGS)[number]["id"];

function settingId(raw: string): SettingId {
  const l = raw.toLowerCase();
  if (l.includes("tele")) return "Telehealth";
  if (l.includes("school")) return "School";
  if (l.includes("daycare")) return "Daycare";
  if (l.includes("day program") || l.includes("clinic")) return "Day Program";
  if (l.includes("community") || l === "other") return "Community";
  return "Home";
}

function SettingCell({ raw, place }: { raw: string; place: string }) {
  const s = SETTINGS.find((x) => x.id === settingId(raw)) ?? SETTINGS[0];
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span className="inline-flex items-center gap-1 rounded-tag bg-sunken px-2 py-0.5 text-caption font-semibold whitespace-nowrap text-ink-900">
        <span role="img" aria-hidden="true" className="text-label leading-none">
          {s.icon}
        </span>
        {s.label}
      </span>
      <span className="text-caption text-ink-500">
        {s.id === "Telehealth" ? "—" : place || "—"}
      </span>
    </div>
  );
}

function PatientCell({ name, mrn }: { name: string; mrn: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <PersonBadge name={name} kind="patient" size={34} />
      <div className="min-w-0">
        <p className="truncate text-small font-semibold text-ink-900">{name}</p>
        <p className="truncate font-mono text-caption text-ink-500">{mrn || "—"}</p>
      </div>
    </div>
  );
}

/** The dark status switch with a count beside each label. */
function StatusPills<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string; count: number | null }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Show" className="flex flex-wrap items-center gap-2">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className={cn(
              "inline-flex h-10 cursor-pointer items-center gap-2.5 rounded-control px-4 text-small font-semibold transition-colors duration-(--duration-fast) active:scale-[0.98]",
              on ? "bg-ink-900 text-surface" : "bg-sunken text-ink-700 hover:text-ink-900",
            )}
          >
            {o.label}
            <span
              className={cn(
                "min-w-6 rounded-full px-1.5 py-0.5 text-center text-caption font-bold tabular-nums",
                on ? "bg-accent-fill text-on-accent" : "bg-surface text-ink-700",
              )}
            >
              {o.count ?? "…"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A row of count cards (therapies, or settings); one is chosen, and "All" clears the choice. */
function CountCards({
  label,
  allLabel,
  items,
  value,
  onChange,
}: {
  label: string;
  allLabel: string;
  items: { id: string; label: ReactNode; count: number }[];
  value: string;
  onChange: (v: string) => void;
}) {
  const total = items.reduce((n, i) => n + i.count, 0);
  const all = [{ id: "", label: allLabel, count: total }, ...items];
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid auto-cols-[minmax(104px,1fr)] grid-flow-col gap-2.5 overflow-x-auto pb-0.5"
    >
      {all.map((i) => {
        const on = i.id === value;
        return (
          <button
            key={i.id || "all"}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(on ? "" : i.id)}
            className={cn(
              "flex cursor-pointer flex-col items-start gap-1 rounded-card border bg-surface px-4 py-3 text-left transition-[border-color,box-shadow] duration-(--duration-fast) hover:shadow-lift",
              on ? "border-accent ring-1 ring-accent" : "border-border",
            )}
          >
            <span className="text-h2 leading-none font-semibold text-ink-900 tabular-nums">
              {i.count}
            </span>
            <span className="text-caption text-ink-700">{i.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function Dot({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className={cn("size-2 rounded-full", THERAPY_DOT[name] ?? "bg-ink-500")}
      />
      {therapyShort(name)}
    </span>
  );
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative flex min-w-64 flex-1 items-center">
      <span className="sr-only">Search</span>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3 size-4 text-ink-500"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-control border border-border-strong bg-surface pr-3 pl-9 text-small text-ink-900 placeholder:text-ink-500"
      />
    </label>
  );
}

/** "Rows per page 10 ▾" and the page buttons. */
function Footer({
  total,
  page,
  size,
  onPage,
  onSize,
}: {
  total: number;
  page: number;
  size: number;
  onPage: (p: number) => void;
  onSize: (n: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total ? page * size + 1 : 0;
  const to = Math.min(total, (page + 1) * size);
  const nums = Array.from({ length: pages }, (_, i) => i).filter(
    (i) => pages <= 7 || i === 0 || i === pages - 1 || Math.abs(i - page) <= 1,
  );
  const cell =
    "flex size-9 cursor-pointer items-center justify-center rounded-control border text-small font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3.5">
      <p className="text-small text-ink-700">
        Showing{" "}
        <b className="font-semibold text-ink-900">
          {from}–{to}
        </b>{" "}
        of <b className="font-semibold text-ink-900">{total}</b>
      </p>
      <div className="flex items-center gap-4">
        <span className="flex items-center gap-2 text-small text-ink-700">
          Rows per page
          <SizePick value={size} onChange={onSize} />
        </span>
        <nav aria-label="Pages" className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page === 0}
            onClick={() => onPage(page - 1)}
            className={cn(cell, "border-border bg-surface text-ink-900")}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          {nums.map((i, k) => (
            <span key={i} className="flex items-center gap-1.5">
              {k > 0 && nums[k - 1] !== i - 1 && <span className="text-ink-500">…</span>}
              <button
                type="button"
                aria-current={i === page ? "page" : undefined}
                onClick={() => onPage(i)}
                className={cn(
                  cell,
                  i === page
                    ? "border-accent-fill bg-accent-fill text-on-accent"
                    : "border-border bg-surface text-ink-900 hover:border-border-strong",
                )}
              >
                {i + 1}
              </button>
            </span>
          ))}
          <button
            type="button"
            aria-label="Next page"
            disabled={page >= pages - 1}
            onClick={() => onPage(page + 1)}
            className={cn(cell, "border-border bg-surface text-ink-900")}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </nav>
      </div>
    </div>
  );
}

function SizePick({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (ev: MouseEvent) => {
      if (!box.current?.contains(ev.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Rows per page: ${value}`}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-control border border-border bg-surface px-2.5 text-small font-semibold text-ink-900"
      >
        {value}
        <ChevronDown className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
      </button>
      {open && (
        <ul
          role="listbox"
          className="absolute right-0 bottom-full z-30 mb-1 rounded-control border border-border bg-raised p-1 shadow-overlay"
        >
          {[10, 25, 50].map((n) => (
            <li key={n}>
              <button
                type="button"
                role="option"
                aria-selected={n === value}
                onClick={() => {
                  onChange(n);
                  setOpen(false);
                }}
                className={cn(
                  "w-full cursor-pointer rounded-control px-4 py-1.5 text-left text-small hover:bg-sunken",
                  n === value ? "bg-accent-tint font-semibold text-accent" : "text-ink-900",
                )}
              >
                {n}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The card that holds a list: status pills, count cards, filters, table and footer. */
function ListCard({
  pills,
  cards,
  filters,
  children,
}: {
  pills: ReactNode;
  cards: ReactNode;
  filters: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      data-no-photo
      className="mt-5 overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="border-b border-border px-5 py-4">{pills}</div>
      <div className="border-b border-border px-5 py-4">{cards}</div>
      <div className="flex flex-wrap items-center gap-2 px-5 py-4">{filters}</div>
      {children}
    </section>
  );
}

const th = "px-4 py-3 text-left label-caps text-ink-500 whitespace-nowrap";
const td = "px-4 py-3 align-middle";

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1080px] border-collapse">
        <thead className="border-y border-border bg-sunken">
          <tr>
            {head.map((h, i) => (
              <th key={h || i} scope="col" className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <tr>
      <td colSpan={9} className="px-5 py-10 text-center text-small text-ink-500">
        {text}
      </td>
    </tr>
  );
}

function Need({
  tone,
  children,
}: {
  tone: "over" | "watch" | "healthy" | "plain";
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "text-small font-semibold whitespace-nowrap",
        tone === "over" && "text-over",
        tone === "watch" && "text-watch",
        tone === "healthy" && "text-healthy",
        tone === "plain" && "font-normal text-ink-700",
      )}
    >
      {children}
    </span>
  );
}

function Act({
  href,
  children,
  quiet = false,
}: {
  href: string;
  children: ReactNode;
  quiet?: boolean;
}) {
  return (
    <ButtonLink href={href} variant={quiet ? "soft" : "primary"} size="sm" className="h-9 px-4">
      {children}
    </ButtonLink>
  );
}

function usePaging(key: string) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [seen, setSeen] = useState(key);
  // A new filter starts from the first page.
  if (seen !== key) {
    setSeen(key);
    setPage(0);
  }
  return { page, size, setPage, setSize: (n: number) => (setSize(n), setPage(0)) };
}

const options = (list: string[]) =>
  [...new Set(list.filter(Boolean))].sort().map((x) => ({ id: x, label: x }));
const therapyOptions = (list: string[]) =>
  [...new Set(list)]
    .sort((a, b) => order(a) - order(b))
    .map((x) => ({ id: x, label: therapyShort(x) }));
const order = (d: string) => {
  const i = THERAPY_ORDER.indexOf(d);
  return i < 0 ? 99 : i;
};

function therapyCards(rows: { discipline: string }[], all: string[]) {
  const counts = new Map<string, number>();
  for (const d of all) counts.set(d, 0);
  for (const r of rows) counts.set(r.discipline, (counts.get(r.discipline) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => order(a[0]) - order(b[0]))
    .map(([id, count]) => ({ id, count, label: <Dot name={id} /> }));
}

const matches = (q: string, ...fields: string[]) => {
  const s = q.trim().toLowerCase();
  return !s || fields.some((f) => f.toLowerCase().includes(s));
};

function download(name: string, rows: string[][]) {
  const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const shortDate = (iso: string) => fmt(iso, { weekday: "short", day: "numeric", month: "short" });
const dayMonth = (iso: string) => fmt(iso, { day: "numeric", month: "short" });
const clock = (iso: string) => fmt(iso, { hour: "numeric", minute: "2-digit" }).toLowerCase();

function whenText(iso: string, now: number) {
  const k = keyOf(new Date(iso).getTime());
  if (k === keyOf(now)) return `Today, ${clock(iso)}`;
  if (k === keyOf(now - DAY)) return `Yesterday, ${clock(iso)}`;
  if (k === keyOf(now + DAY)) return `Tomorrow, ${clock(iso)}`;
  return shortDate(iso);
}

const hoursLabel = (ms: number) => {
  const h = Math.max(1, Math.round(ms / 3_600_000));
  return h < 24 ? `${h} h` : `${Math.round(h / 24)} ${Math.round(h / 24) === 1 ? "day" : "days"}`;
};

const dateFilters = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "last7", label: "Last 7 days" },
  { id: "next7", label: "Next 7 days" },
] as const;

function inDate(id: string, iso: string, now: number) {
  if (!id) return true;
  const t = new Date(iso).getTime();
  const today = dayStart(now);
  if (id === "today") return t >= today && t < today + DAY;
  if (id === "last7") return t >= today - 6 * DAY && t < today + DAY;
  if (id === "next7") return t >= today && t < today + 7 * DAY;
  const weekday = (new Date(today + 10 * 3_600_000).getUTCDay() + 6) % 7;
  const monday = today - weekday * DAY;
  return t >= monday && t < monday + 7 * DAY;
}

/* ------------------------------------------------------------------ sessions */

type SessionView = "needs" | "today" | "upcoming" | "completed" | "cancelled" | "all";
type Needed = {
  text: string;
  tone: "over" | "watch" | "healthy" | "plain";
  action: string;
  href: string;
} | null;

const finished = (r: SessionRow) =>
  r.attendance === "Completed" || r.attendance === "Partially Completed";

/** What a visit needs next, most urgent first; null when nothing is outstanding. */
function sessionNeed(r: SessionRow, clashWith: string | null, now: number): Needed {
  const open = `/care/sessions/${r.id}`;
  if (r.attendance === "Safety Stop")
    return { text: "Safety stop – escalate", tone: "over", action: "Open session", href: open };
  if (r.attendance === "In Progress" || r.attendance === "Arrived") {
    const late = now - new Date(r.end).getTime();
    if (late > 0)
      return {
        text: `Not ended – ${hoursLabel(late)}`,
        tone: "over",
        action: "Open session",
        href: open,
      };
  }
  const upcoming = ["Scheduled", "Confirmed"].includes(r.attendance);
  if (upcoming && clashWith)
    return {
      text: `Clash with ${clashWith}`,
      tone: "over",
      action: "Fix clash",
      href: "/care/schedule",
    };
  if (upcoming || r.attendance === "In Progress") {
    const h = Number(fmt(r.start, { hour: "numeric", hourCycle: "h23" }));
    if (h < 8)
      return {
        text: "Booked before 8 am – check",
        tone: "over",
        action: "Check time",
        href: "/care/schedule",
      };
    if (h >= 18)
      return {
        text: "Booked after 6 pm – check",
        tone: "over",
        action: "Check time",
        href: "/care/schedule",
      };
  }
  if (r.attendance === "No Show" && r.next !== "Done")
    return { text: "Did not attend – follow up", tone: "over", action: "Follow up", href: open };
  if (finished(r) && r.record === "Not Started")
    return { text: "Note to write", tone: "watch", action: "Write note", href: open };
  if (finished(r) && (r.record === "Draft" || r.record === "Awaiting Review"))
    return { text: "Note to sign", tone: "watch", action: "Sign note", href: open };
  if (finished(r) && r.goals && r.goals.done === 0)
    return { text: "Goal results missing", tone: "watch", action: "Add results", href: open };
  if (finished(r) && r.next !== "Done" && r.canEdit)
    return { text: r.next, tone: "watch", action: "Open session", href: open };
  return null;
}

function sessionLabel(r: SessionRow) {
  if (r.series) return `Session ${r.series.index} of ${r.series.total}`;
  if (r.purpose === "Initial Assessment") return "Initial assessment";
  if (r.purpose === "Assessment Continuation") return "Assessment";
  if (r.purpose === "Review" || r.purpose === "Reassessment") return r.purpose;
  if (r.purpose === "Care Coordination") return "Coordination";
  return "Visit";
}

function SessionsList({ onExport }: { onExport: Exporter }) {
  const now = useNow() ?? 0;
  const { data, error, loading, reload } = useResource<{ rows: SessionRow[] }>(
    "/api/care/sessions",
  );
  const [view, setView] = useState<SessionView>("needs");
  const [therapy, setTherapy] = useState("");
  const [q, setQ] = useState("");
  const [f, setF] = useState({
    setting: "",
    program: "",
    type: "",
    therapist: "",
    date: "",
    note: "",
  });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const enriched = useMemo(() => {
    const rows = data?.rows ?? [];
    const live = rows.filter((r) => !["Cancelled", "No Show"].includes(r.attendance));
    return rows.map((r) => {
      const s = new Date(r.start).getTime();
      const e = new Date(r.end).getTime();
      const other = ["Scheduled", "Confirmed"].includes(r.attendance)
        ? live.find(
            (o) =>
              o.id !== r.id &&
              o.therapist === r.therapist &&
              new Date(o.start).getTime() < e &&
              s < new Date(o.end).getTime(),
          )
        : undefined;
      return { r, need: sessionNeed(r, other ? clock(other.start) : null, now) };
    });
  }, [data, now]);

  const base = enriched.filter(
    ({ r }) =>
      matches(q, r.participant, r.participantId, r.ref, r.apt) &&
      (!f.setting || settingId(r.mode) === f.setting) &&
      (!f.program || r.program === f.program) &&
      (!f.type || sessionKind(r) === f.type) &&
      (!f.therapist || r.therapist === f.therapist) &&
      (!f.note || r.record === f.note) &&
      inDate(f.date, r.start, now),
  );
  const todayKey = keyOf(now);
  const inView = (x: (typeof base)[number], v: SessionView) => {
    const k = keyOf(new Date(x.r.start).getTime());
    if (v === "needs") return Boolean(x.need) && x.need?.tone !== "plain";
    if (v === "today") return k === todayKey;
    if (v === "upcoming") return k > todayKey && !["Cancelled", "No Show"].includes(x.r.attendance);
    if (v === "completed") return finished(x.r);
    if (v === "cancelled") return x.r.attendance === "Cancelled" || x.r.attendance === "No Show";
    return true;
  };
  const views: { id: SessionView; label: string }[] = [
    { id: "needs", label: "Needs action" },
    { id: "today", label: "Today" },
    { id: "upcoming", label: "Upcoming" },
    { id: "completed", label: "Completed" },
    { id: "cancelled", label: "Cancelled / DNA" },
    { id: "all", label: "All" },
  ];
  const inTab = base.filter((x) => inView(x, view));
  const shown = inTab
    .filter((x) => !therapy || x.r.discipline === therapy)
    .sort((a, b) => {
      if (view === "upcoming") return a.r.start.localeCompare(b.r.start);
      if (view === "needs")
        return rank(a.need) - rank(b.need) || b.r.start.localeCompare(a.r.start);
      return b.r.start.localeCompare(a.r.start);
    });
  const paging = usePaging(JSON.stringify([view, therapy, q, f]));
  const pageRows = shown.slice(paging.page * paging.size, (paging.page + 1) * paging.size);

  const exportKey = shown.map((x) => x.r.id).join();
  useEffect(() => {
    onExport({
      name: "clinical-work-sessions",
      rows: [
        [
          "Patient",
          "MRN",
          "Session",
          "Therapy",
          "Setting",
          "Place",
          "Therapist",
          "When",
          "Goal results",
          "What's needed",
        ],
        ...shown.map(({ r, need }) => [
          r.participant,
          r.participantId,
          sessionLabel(r),
          r.discipline,
          r.mode,
          r.place,
          r.therapist,
          r.start,
          r.goals ? `${r.goals.done} of ${r.goals.total}` : "",
          need?.text ?? "",
        ]),
      ],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the shown rows change
  }, [exportKey]);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  const rows = data?.rows ?? [];
  return (
    <ListCard
      pills={
        <StatusPills
          value={view}
          onChange={setView}
          options={views.map((v) => ({
            ...v,
            count: loading && !data ? null : base.filter((x) => inView(x, v.id)).length,
          }))}
        />
      }
      cards={
        <CountCards
          label="Therapies"
          allLabel="All therapies"
          value={therapy}
          onChange={setTherapy}
          items={therapyCards(
            inTab.map((x) => x.r),
            rows.map((r) => r.discipline),
          )}
        />
      }
      filters={
        <>
          <SearchBox value={q} onChange={setQ} placeholder="Search patient, MRN or session ID" />
          <FilterPill
            label="Setting"
            value={f.setting}
            onChange={set("setting")}
            options={SETTINGS.map((s) => ({ id: s.id, label: s.label }))}
          />
          <FilterPill
            label="Program"
            value={f.program}
            onChange={set("program")}
            options={options(rows.map((r) => r.program))}
          />
          <FilterPill
            label="Visit type"
            value={f.type}
            onChange={set("type")}
            options={["Assessment", "Session", "Review", "Coordination"].map((x) => ({
              id: x,
              label: x,
            }))}
          />
          <FilterPill
            label="Therapist"
            value={f.therapist}
            onChange={set("therapist")}
            options={options(rows.map((r) => r.therapist))}
          />
          <FilterPill
            label="Date"
            value={f.date}
            onChange={set("date")}
            options={[...dateFilters]}
          />
          <FilterPill
            label="Note"
            value={f.note}
            onChange={set("note")}
            options={["Not Started", "Draft", "Awaiting Review", "Signed", "Amended"].map((x) => ({
              id: x,
              label: x === "Not Started" ? "Not written" : x,
            }))}
          />
        </>
      }
    >
      <Table
        head={[
          "Patient",
          "Session",
          "Therapy",
          "Setting",
          "Therapist",
          "When",
          "Goal results",
          "What's needed",
          "",
        ]}
      >
        {loading && !data ? (
          <SkeletonRows />
        ) : pageRows.length === 0 ? (
          <Empty text="Nothing here. Try another tab or clear a filter." />
        ) : (
          pageRows.map(({ r, need }) => (
            <tr key={r.id} className="transition-colors hover:bg-sunken/60">
              <td className={td}>
                <PatientCell name={r.participant} mrn={r.participantId} />
              </td>
              <td className={cn(td, "text-small font-semibold whitespace-nowrap text-ink-900")}>
                {sessionLabel(r)}
              </td>
              <td className={td}>
                <Therapy name={r.discipline} />
              </td>
              <td className={td}>
                <SettingCell raw={r.mode} place={r.place} />
              </td>
              <td className={cn(td, "text-small whitespace-nowrap text-ink-900")}>{r.therapist}</td>
              <td className={cn(td, "text-small whitespace-nowrap text-ink-900")}>
                {whenText(r.start, now)}
              </td>
              <td className={cn(td, "text-small font-semibold text-ink-900 tabular-nums")}>
                {r.goals ? `${r.goals.done} of ${r.goals.total}` : "—"}
              </td>
              <td className={td}>
                {need ? (
                  <Need tone={need.tone}>{need.text}</Need>
                ) : (
                  <Need tone="plain">{doneText(r)}</Need>
                )}
              </td>
              <td className={cn(td, "text-right")}>
                {need ? (
                  <Act href={need.href}>{need.action}</Act>
                ) : (
                  <Act href={`/care/sessions/${r.id}`} quiet>
                    Open
                  </Act>
                )}
              </td>
            </tr>
          ))
        )}
      </Table>
      <Footer
        total={shown.length}
        page={paging.page}
        size={paging.size}
        onPage={paging.setPage}
        onSize={paging.setSize}
      />
    </ListCard>
  );
}

const rank = (n: Needed) => (n?.tone === "over" ? 0 : n?.tone === "watch" ? 1 : 2);

function sessionKind(r: SessionRow) {
  if (r.purpose === "Initial Assessment" || r.purpose === "Assessment Continuation")
    return "Assessment";
  if (r.purpose === "Review" || r.purpose === "Reassessment") return "Review";
  if (r.purpose === "Care Coordination") return "Coordination";
  return "Session";
}

function doneText(r: SessionRow) {
  if (r.attendance === "Cancelled") return "Cancelled";
  if (r.attendance === "No Show") return "Did not attend";
  if (["Scheduled", "Confirmed"].includes(r.attendance))
    return r.attendance === "Confirmed" ? "Confirmed" : "Booked";
  if (finished(r)) return "Note signed";
  return r.attendance;
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 6 }, (_, i) => (
        <tr key={i}>
          <td colSpan={9} className="px-4 py-3">
            <Skeleton className="h-10" />
          </td>
        </tr>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ assessments */

type AssessView = "needs" | "progress" | "due" | "signed" | "all";
const signedStates = ["Finalised", "Amended"];

function assessNeed(r: AssessRow, now: number): Needed {
  const open = `/care/assessments/${r.id}`;
  if (r.status === "Cancelled") return null;
  if (signedStates.includes(r.status)) return null;
  const late = r.due ? now - new Date(r.due).getTime() : 0;
  if (late > DAY)
    return { text: `Overdue – ${hoursLabel(late)}`, tone: "over", action: "Open", href: open };
  if (r.status === "Pending Signature")
    return { text: "Report to sign", tone: "watch", action: "Sign report", href: open };
  if (r.status === "Pending Review")
    return { text: "Waiting for review", tone: "watch", action: "Review", href: open };
  if (r.status === "Paused") return { text: "Paused", tone: "watch", action: "Resume", href: open };
  if (r.status === "Requested")
    return { text: "Not started", tone: "watch", action: "Start", href: open };
  if (r.status === "Ready")
    return { text: "Ready to begin", tone: "watch", action: "Begin", href: open };
  return { text: `${r.progress}% done`, tone: "plain", action: "Continue", href: open };
}

function AssessmentsList({ onExport }: { onExport: Exporter }) {
  const now = useNow() ?? 0;
  const { data, error, loading, reload } = useResource<{ rows: AssessRow[] }>(
    "/api/care/assessments",
  );
  const [view, setView] = useState<AssessView>("needs");
  const [therapy, setTherapy] = useState("");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ setting: "", program: "", purpose: "", clinician: "", risk: "" });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const rows = data?.rows ?? [];
  const base = rows
    .map((r) => ({ r, need: assessNeed(r, now) }))
    .filter(
      ({ r }) =>
        matches(q, r.participant, r.participantId, r.ref, r.support) &&
        (!f.setting || settingId(r.mode) === f.setting) &&
        (!f.program || r.program === f.program) &&
        (!f.purpose || r.purpose === f.purpose) &&
        (!f.clinician || r.clinician === f.clinician) &&
        (!f.risk || r.risk === f.risk),
    );
  const inView = (x: (typeof base)[number], v: AssessView) => {
    if (v === "needs") return Boolean(x.need) && x.need?.tone !== "plain";
    if (v === "progress")
      return ["In Progress", "Paused", "Ready", "Requested"].includes(x.r.status);
    if (v === "due")
      return (
        !signedStates.includes(x.r.status) &&
        x.r.status !== "Cancelled" &&
        Boolean(x.r.due) &&
        new Date(x.r.due ?? 0).getTime() < now + 7 * DAY
      );
    if (v === "signed") return signedStates.includes(x.r.status);
    return true;
  };
  const views: { id: AssessView; label: string }[] = [
    { id: "needs", label: "Needs action" },
    { id: "progress", label: "In progress" },
    { id: "due", label: "Due this week" },
    { id: "signed", label: "Signed" },
    { id: "all", label: "All" },
  ];
  const inTab = base.filter((x) => inView(x, view));
  const shown = inTab
    .filter((x) => !therapy || x.r.discipline === therapy)
    .sort((a, b) => rank(a.need) - rank(b.need) || (a.r.due ?? "9").localeCompare(b.r.due ?? "9"));
  const paging = usePaging(JSON.stringify([view, therapy, q, f]));
  const pageRows = shown.slice(paging.page * paging.size, (paging.page + 1) * paging.size);

  const exportKey = shown.map((x) => x.r.id).join();
  useEffect(() => {
    onExport({
      name: "clinical-work-assessments",
      rows: [
        [
          "Patient",
          "MRN",
          "Assessment",
          "Therapy",
          "Setting",
          "Clinician",
          "Due",
          "Progress",
          "Status",
          "What's needed",
        ],
        ...shown.map(({ r, need }) => [
          r.participant,
          r.participantId,
          r.support,
          r.discipline,
          r.mode,
          r.clinician,
          r.due ?? "",
          `${r.progress}%`,
          r.status,
          need?.text ?? "",
        ]),
      ],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the shown rows change
  }, [exportKey]);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  return (
    <ListCard
      pills={
        <StatusPills
          value={view}
          onChange={setView}
          options={views.map((v) => ({
            ...v,
            count: loading && !data ? null : base.filter((x) => inView(x, v.id)).length,
          }))}
        />
      }
      cards={
        <CountCards
          label="Therapies"
          allLabel="All therapies"
          value={therapy}
          onChange={setTherapy}
          items={therapyCards(
            inTab.map((x) => x.r),
            rows.map((r) => r.discipline),
          )}
        />
      }
      filters={
        <>
          <SearchBox value={q} onChange={setQ} placeholder="Search patient, MRN or assessment ID" />
          <FilterPill
            label="Setting"
            value={f.setting}
            onChange={set("setting")}
            options={SETTINGS.map((s) => ({ id: s.id, label: s.label }))}
          />
          <FilterPill
            label="Program"
            value={f.program}
            onChange={set("program")}
            options={options(rows.map((r) => r.program))}
          />
          <FilterPill
            label="Purpose"
            value={f.purpose}
            onChange={set("purpose")}
            options={options(rows.map((r) => r.purpose))}
          />
          <FilterPill
            label="Clinician"
            value={f.clinician}
            onChange={set("clinician")}
            options={options(rows.map((r) => r.clinician))}
          />
          <FilterPill
            label="Risk"
            value={f.risk}
            onChange={set("risk")}
            options={options(rows.map((r) => r.risk))}
          />
        </>
      }
    >
      <Table
        head={[
          "Patient",
          "Assessment",
          "Therapy",
          "Setting",
          "Clinician",
          "Due",
          "Progress",
          "What's needed",
          "",
        ]}
      >
        {loading && !data ? (
          <SkeletonRows />
        ) : pageRows.length === 0 ? (
          <Empty text="Nothing here. Try another tab or clear a filter." />
        ) : (
          pageRows.map(({ r, need }) => (
            <tr key={r.id} className="transition-colors hover:bg-sunken/60">
              <td className={td}>
                <PatientCell name={r.participant} mrn={r.participantId} />
              </td>
              <td className={td}>
                <p className="max-w-56 truncate text-small font-semibold text-ink-900">
                  {r.support}
                </p>
                <p className="text-caption text-ink-500">{r.purpose || r.status}</p>
              </td>
              <td className={td}>
                <Therapy name={r.discipline} />
              </td>
              <td className={td}>
                <SettingCell raw={r.mode} place={r.place} />
              </td>
              <td className={cn(td, "text-small whitespace-nowrap text-ink-900")}>{r.clinician}</td>
              <td className={cn(td, "text-small whitespace-nowrap text-ink-900")}>
                {r.due ? dayMonth(r.due) : "—"}
              </td>
              <td className={td}>
                <span className="flex items-center gap-2">
                  <span className="h-1.5 w-16 overflow-hidden rounded-full bg-sunken">
                    <span
                      className="block h-full rounded-full bg-accent-fill"
                      style={{ width: `${Math.max(r.progress, 3)}%` }}
                    />
                  </span>
                  <span className="text-caption text-ink-700 tabular-nums">{r.progress}%</span>
                </span>
              </td>
              <td className={td}>
                {need ? (
                  <Need tone={need.tone}>{need.text}</Need>
                ) : (
                  <Need tone={r.status === "Cancelled" ? "plain" : "healthy"}>
                    {r.status === "Cancelled" ? "Cancelled" : "Report signed"}
                  </Need>
                )}
              </td>
              <td className={cn(td, "text-right")}>
                {need ? (
                  <Act href={need.href}>{need.action}</Act>
                ) : (
                  <Act href={`/care/assessments/${r.id}`} quiet>
                    Open
                  </Act>
                )}
              </td>
            </tr>
          ))
        )}
      </Table>
      <Footer
        total={shown.length}
        page={paging.page}
        size={paging.size}
        onPage={paging.setPage}
        onSize={paging.setSize}
      />
    </ListCard>
  );
}

/* ------------------------------------------------------------------ follow-ups */

type TaskView = "overdue" | "today" | "upcoming" | "done" | "all";
const closed = (r: TaskRow) => r.status === "Completed" || r.status === "Cancelled";

/** The short tag under a task: "Call", "Referral", "Booking". */
const TASK_TAG: Record<string, string> = {
  "Clinical Follow-up": "Task",
  "Patient Communication": "Call",
  "Appointment Request": "Booking",
  "Care Coordination": "Share info",
  "Administrative Handoff": "Admin",
  "Safety Review": "Safety",
};

/** The one-click action for an open task; anything that needs a form opens the task. */
function taskAction(r: TaskRow): { label: string; done: boolean } {
  if (r.suggestion === "pending") return { label: "Review", done: false };
  if (r.category === "Patient Communication") return { label: "Log call", done: false };
  if (r.category === "Referral") return { label: "Send referral", done: false };
  if (r.category === "Appointment Request") return { label: "Book", done: false };
  if (
    r.category === "Documentation" ||
    r.category === "Safety Review" ||
    r.category === "Supervision"
  )
    return { label: "Open", done: false };
  return { label: "Mark done", done: true };
}

function FollowUpsList({
  adding,
  onAdded,
  onExport,
}: {
  adding: boolean;
  onAdded: () => void;
  onExport: Exporter;
}) {
  const now = useNow() ?? 0;
  const { data, error, loading, reload } = useResource<{ rows: TaskRow[]; options: Options }>(
    "/api/care/coordination",
  );
  const [view, setView] = useState<TaskView>("overdue");
  const [setting, setSetting] = useState("");
  const [q, setQ] = useState("");
  const [f, setF] = useState({
    type: "",
    therapy: "",
    program: "",
    owner: "",
    due: "",
    priority: "",
  });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const [finishing, setFinishing] = useState<TaskRow | null>(null);
  const rows = (data?.rows ?? []).filter((r) => r.suggestion !== "rejected");
  const todayKey = keyOf(now);
  const dueKey = (r: TaskRow) => (r.dueAt ? keyOf(new Date(r.dueAt).getTime()) : "");
  const base = rows.filter(
    (r) =>
      matches(q, r.title, r.participant ?? "", r.participantId, r.ref) &&
      (!f.type || r.category === f.type) &&
      (!f.therapy || r.discipline === f.therapy) &&
      (!f.program || r.program === f.program) &&
      (!f.owner || r.assignee === f.owner) &&
      (!f.priority || r.priority === f.priority) &&
      (!f.due || (r.dueAt ? inDate(f.due, r.dueAt, now) : false)),
  );
  const inView = (r: TaskRow, v: TaskView) => {
    if (v === "done") return r.status === "Completed";
    if (v === "all") return true;
    if (closed(r)) return false;
    if (v === "overdue") return r.overdue;
    if (v === "today") return !r.overdue && dueKey(r) === todayKey;
    return !r.overdue && dueKey(r) !== todayKey;
  };
  const views: { id: TaskView; label: string }[] = [
    { id: "overdue", label: "Overdue" },
    { id: "today", label: "Due today" },
    { id: "upcoming", label: "Upcoming" },
    { id: "done", label: "Done" },
    { id: "all", label: "All" },
  ];
  const inTab = base.filter((r) => inView(r, view));
  const shown = inTab
    .filter((r) => !setting || settingId(r.setting) === setting)
    .sort((a, b) =>
      view === "done"
        ? (b.completedAt ?? "").localeCompare(a.completedAt ?? "")
        : (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9"),
    );
  const paging = usePaging(JSON.stringify([view, setting, q, f]));
  const pageRows = shown.slice(paging.page * paging.size, (paging.page + 1) * paging.size);
  const settingCounts = SETTINGS.map((s) => ({
    id: s.id as string,
    count: inTab.filter((r) => r.clientId && settingId(r.setting) === s.id).length,
    label: (
      <span className="inline-flex items-center gap-1">
        <span role="img" aria-hidden="true">
          {s.icon}
        </span>
        {s.id === "Home" ? "Home visit (doorstep)" : s.label}
      </span>
    ),
  }));

  const exportKey = shown.map((r) => r.id).join();
  useEffect(() => {
    onExport({
      name: "clinical-work-follow-ups",
      rows: [
        [
          "Task",
          "Type",
          "Patient",
          "MRN",
          "Created from",
          "Therapy",
          "Setting",
          "Owner",
          "Due",
          "Status",
        ],
        ...shown.map((r) => [
          r.title,
          r.category,
          r.participant ?? "",
          r.participantId,
          r.sourceLink?.label ?? r.source,
          r.discipline,
          r.setting,
          r.assignee,
          r.dueAt ?? "",
          r.status,
        ]),
      ],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the shown rows change
  }, [exportKey]);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  return (
    <>
      <ListCard
        pills={
          <StatusPills
            value={view}
            onChange={setView}
            options={views.map((v) => ({
              ...v,
              count: loading && !data ? null : base.filter((r) => inView(r, v.id)).length,
            }))}
          />
        }
        cards={
          <CountCards
            label="Settings"
            allLabel="◎ All settings"
            value={setting}
            onChange={setSetting}
            items={settingCounts}
          />
        }
        filters={
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search task, patient or MRN" />
            <FilterPill
              label="Task type"
              value={f.type}
              onChange={set("type")}
              options={options(rows.map((r) => r.category))}
            />
            <FilterPill
              label="Therapy"
              value={f.therapy}
              onChange={set("therapy")}
              options={therapyOptions(rows.map((r) => r.discipline).filter(Boolean))}
            />
            <FilterPill
              label="Program"
              value={f.program}
              onChange={set("program")}
              options={options(rows.map((r) => r.program))}
            />
            <FilterPill
              label="Owner"
              value={f.owner}
              onChange={set("owner")}
              options={options(rows.map((r) => r.assignee))}
            />
            <FilterPill
              label="Due"
              value={f.due}
              onChange={set("due")}
              options={[...dateFilters]}
            />
            <FilterPill
              label="Priority"
              value={f.priority}
              onChange={set("priority")}
              options={options(rows.map((r) => r.priority))}
            />
          </>
        }
      >
        <Table head={["Task", "Patient", "Created from", "Setting", "Owner", "Due", "Status", ""]}>
          {loading && !data ? (
            <SkeletonRows />
          ) : pageRows.length === 0 ? (
            <Empty text="Nothing here. Try another tab or clear a filter." />
          ) : (
            pageRows.map((r) => {
              const act = taskAction(r);
              const href = `/care/coordination/${r.id}`;
              return (
                <tr key={r.id} className="transition-colors hover:bg-sunken/60">
                  <td className={td}>
                    <Link
                      href={href}
                      className="text-small font-semibold text-ink-900 hover:text-accent"
                    >
                      {r.title}
                    </Link>
                    <span className="mt-1 block">
                      <span className="rounded-tag bg-sunken px-2 py-0.5 text-caption font-semibold text-ink-700">
                        {TASK_TAG[r.category] ?? r.category}
                      </span>
                    </span>
                  </td>
                  <td className={td}>
                    {r.participant ? (
                      <div>
                        <p className="text-small font-semibold text-ink-900">{r.participant}</p>
                        <p className="font-mono text-caption text-ink-500">
                          {r.participantId || "—"}
                        </p>
                      </div>
                    ) : (
                      <span className="text-small text-ink-500">No patient</span>
                    )}
                  </td>
                  <td className={td}>
                    <p className="text-small font-semibold text-ink-900">
                      {r.sourceLink?.label ?? createdFrom(r.source)}
                    </p>
                    {r.discipline && (
                      <p className="text-caption font-semibold text-ink-700">
                        <Dot name={r.discipline} />
                      </p>
                    )}
                  </td>
                  <td className={td}>
                    {r.clientId ? (
                      <SettingCell raw={r.setting} place={r.place} />
                    ) : (
                      <span className="text-ink-500">—</span>
                    )}
                  </td>
                  <td className={cn(td, "text-small whitespace-nowrap text-ink-900")}>
                    {r.assignee}
                  </td>
                  <td className={cn(td, "text-small whitespace-nowrap text-ink-900")}>
                    {r.dueAt ? dayMonth(r.dueAt) : "—"}
                  </td>
                  <td className={td}>
                    <TaskStatus r={r} now={now} />
                  </td>
                  <td className={cn(td, "text-right")}>
                    {closed(r) ? (
                      <Act href={href} quiet>
                        Open
                      </Act>
                    ) : act.done ? (
                      <Button
                        variant="primary"
                        size="sm"
                        className="h-9 px-4"
                        onClick={() => setFinishing(r)}
                      >
                        Mark done
                      </Button>
                    ) : (
                      <Act href={href}>{act.label}</Act>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </Table>
        <Footer
          total={shown.length}
          page={paging.page}
          size={paging.size}
          onPage={paging.setPage}
          onSize={paging.setSize}
        />
      </ListCard>
      {finishing && (
        <MarkDone
          r={finishing}
          onClose={() => setFinishing(null)}
          onDone={() => {
            setFinishing(null);
            reload();
          }}
        />
      )}
      {adding && data && (
        <NewTask
          options={data.options}
          onClose={onAdded}
          onCreated={() => {
            onAdded();
            toast("Task added", { tone: "success" });
            reload();
          }}
        />
      )}
    </>
  );
}

function createdFrom(source: string) {
  if (source === "Appointment") return "Session";
  if (source === "Manual") return "Added by hand";
  if (source === "Automation") return "Rule";
  return source;
}

function TaskStatus({ r, now }: { r: TaskRow; now: number }) {
  if (r.status === "Completed")
    return <Need tone="healthy">Done{r.completedAt ? ` ${dayMonth(r.completedAt)}` : ""}</Need>;
  if (r.status === "Cancelled") return <Need tone="plain">Cancelled</Need>;
  if (!r.dueAt) return <Need tone="plain">{r.status}</Need>;
  const days = Math.round((dayStart(now) - dayStart(new Date(r.dueAt).getTime())) / DAY);
  if (r.overdue)
    return (
      <Need tone="over">
        {days <= 0 ? "Overdue" : `${days} ${days === 1 ? "day" : "days"} overdue`}
      </Need>
    );
  if (days === 0) return <Need tone="watch">Due today</Need>;
  const ahead = -days;
  return (
    <Need tone="plain">
      {r.status.startsWith("Waiting") ? r.status : `In ${ahead} ${ahead === 1 ? "day" : "days"}`}
    </Need>
  );
}

/** Completing a task asks for the outcome where the rules need one; the server checks it again. */
function MarkDone({ r, onClose, onDone }: { r: TaskRow; onClose: () => void; onDone: () => void }) {
  const [outcome, setOutcome] = useState("");
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const required = needsOutcome.includes(r.category);
  return (
    <Dialog
      title="Mark as done"
      description={`${r.title}${r.participant ? ` · ${r.participant}` : ""}`}
      size="sm"
      onRequestClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={busy || (required && outcome.trim().length < 5)}
            onClick={async () => {
              setBusy(true);
              setFail(null);
              try {
                await api(`/api/care/coordination/${r.id}`, {
                  body: { type: "status", to: "Completed", reason: "", outcome: outcome.trim() },
                });
                toast("Task done", { tone: "success" });
                onDone();
              } catch (e) {
                setFail(e instanceof Error ? e.message : "That didn't work.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Mark done
          </Button>
        </>
      }
    >
      <TextArea
        label={required ? "What was the outcome?" : "Outcome (optional)"}
        required={required}
        rows={3}
        value={outcome}
        onChange={setOutcome}
        placeholder="For example, grab rail ordered and delivery booked for Fri"
      />
      {fail && (
        <p role="alert" className="mt-2 text-small text-over">
          {fail}
        </p>
      )}
    </Dialog>
  );
}
