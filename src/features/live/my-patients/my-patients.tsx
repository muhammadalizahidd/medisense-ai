"use client";

import {
  CalendarDays,
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  Hand,
  House,
  ListChecks,
  MessageCircle,
  Search,
  TriangleAlert,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { programLook } from "@/components/ui/care-tags";
import { FilterChips, type ChipOption } from "@/components/ui/filter-chips";
import { KpiCard } from "@/components/ui/kpi-card";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { api, useResource } from "@/lib/live/client";
import {
  inTab,
  programShort,
  summarise,
  stageKinds,
  type MyPatientRow,
  type MyPatientsDto,
  type Tab,
} from "@/lib/live/my-patients";
import type { TherapistHomeDto } from "@/lib/live/types";
import { programChoices, type Program } from "@/lib/live/program";
import { EmptyNote, ErrorNote, LiveBadge, Skeleton } from "../bits";
import { PrecautionRead, usePrecaution } from "../precaution-read";
import { RequestCard } from "../therapist-home";
import { BookVisitPanel } from "../quick-book";
import { PatientCard, PatientTable } from "./rows";

const PAGE = 10;
const tabs: readonly Tab[] = ["all", "week", "todo", "no-visit", "precautions"];
const tabLabel: Record<Tab, string> = {
  all: "All",
  week: "Seeing this week",
  todo: "Need something",
  "no-visit": "No visit booked",
  precautions: "Precautions",
};

type Filters = {
  tab: Tab;
  program: Program | "all";
  therapy: string;
  setting: string;
  stage: string;
  q: string;
  page: number;
};

const blank: Filters = {
  tab: "all",
  program: "all",
  therapy: "",
  setting: "",
  stage: "",
  q: "",
  page: 0,
};

function readFilters(): Filters {
  const q = new URLSearchParams(window.location.search);
  const tab = q.get("tab");
  return {
    tab: tabs.find((t) => t === tab) ?? "all",
    program: (q.get("program") as Program | null) ?? "all",
    therapy: q.get("therapy") ?? "",
    setting: q.get("setting") ?? "",
    stage: q.get("stage") ?? "",
    q: q.get("q") ?? "",
    page: Math.max(0, Number(q.get("page") ?? 1) - 1) || 0,
  };
}

function writeFilters(f: Filters) {
  const url = new URL(window.location.href);
  const set = (k: string, v: string, empty: string) =>
    v && v !== empty ? url.searchParams.set(k, v) : url.searchParams.delete(k);
  set("tab", f.tab, "all");
  set("program", f.program, "all");
  set("therapy", f.therapy, "");
  set("setting", f.setting, "");
  set("stage", f.stage, "");
  set("q", f.q, "");
  set("page", String(f.page + 1), "1");
  window.history.replaceState(window.history.state, "", url);
}

export type RowActions = {
  selected: ReadonlySet<string>;
  toggle: (id: string) => void;
  book: (r: MyPatientRow) => void;
  precaution: (r: MyPatientRow) => void;
  open: (r: MyPatientRow) => void;
};

/** "My patients": the therapist's own caseload, where each patient is and what they need next. */
export function MyPatients() {
  const router = useRouter();
  const { data, error, loading, reload } = useResource<MyPatientsDto>(
    "/api/care/therapist/patients",
    (e) => e.type === "care" || e.type === "notification",
  );
  const [f, setF] = useState<Filters>(blank);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [booking, setBooking] = useState<MyPatientRow[]>([]);
  const [messaging, setMessaging] = useState(false);
  const [reading, setReading] = useState<MyPatientRow | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once after mount
    setF(readFilters());
  }, []);
  const update = (next: Partial<Filters>) => {
    const merged = { ...f, page: 0, ...next };
    setF(merged);
    writeFilters(merged);
  };

  const rows = useMemo(() => data?.rows ?? [], [data]);
  const filtered = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (f.program === "all" || r.program === f.program) &&
        (!f.therapy || r.therapy === f.therapy) &&
        (!f.setting || r.setting === f.setting) &&
        (!f.stage || r.stage.kind === f.stage) &&
        (!q || `${r.name} ${r.mrn} ${r.suburb}`.toLowerCase().includes(q)),
    );
  }, [rows, f]);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data) return <MyPatientsSkeleton />;

  const counts = summarise(rows);
  const tabCount = (t: Tab) => filtered.filter((r) => inTab(r, t)).length;
  const shown = filtered.filter((r) => inTab(r, f.tab));
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const page = Math.min(f.page, pages - 1);
  const onPage = shown.slice(page * PAGE, page * PAGE + PAGE);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allOnPage = onPage.length > 0 && onPage.every((r) => selected.has(r.id));
  const togglePage = () =>
    setSelected((s) => {
      const n = new Set(s);
      for (const r of onPage) {
        if (allOnPage) n.delete(r.id);
        else n.add(r.id);
      }
      return n;
    });
  const picked = rows.filter((r) => selected.has(r.id));
  const actions: RowActions = {
    selected,
    toggle,
    book: (r) => setBooking([r]),
    precaution: setReading,
    open: (r) => router.push(`/therapist/patients/${r.id}`),
  };

  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
  const programOptions: ChipOption<Program | "all">[] = [
    { id: "all", label: "All" },
    ...programChoices(rows.map((r) => r.program)).map((p) => ({
      id: p,
      label: p,
      icon: programLook[p].icon,
      iconClass: programLook[p].icons,
    })),
  ];
  const programLine = counts.byProgram.map(([p, n]) => `${programShort[p] ?? p} ${n}`).join(" · ");

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-title font-bold text-ink-900">My patients</h1>
          <p className="mt-1 text-small text-ink-500">
            Patients where you are the treating therapist · clinical work editable for your therapy
            only
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LiveBadge />
          <ButtonLink href="/therapist/schedule" variant="secondary">
            <CalendarDays className="size-4" aria-hidden="true" />
            My schedule
          </ButtonLink>
        </div>
      </header>

      {data.requests > 0 && <NewRequests onAnswered={reload} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          label="My patients"
          value={counts.all}
          sub={programLine || "No patients yet"}
          icon={Users}
          onClick={() => update({ tab: "all" })}
        />
        <KpiCard
          label="Seeing this week"
          value={counts.week}
          sub={`${counts.weekAssessments} assessment${counts.weekAssessments === 1 ? "" : "s"} · ${counts.weekSessions} session${counts.weekSessions === 1 ? "" : "s"}`}
          icon={CalendarDays}
          tone="healthy"
          onClick={() => update({ tab: "week" })}
        />
        <KpiCard
          label="Need something"
          value={counts.todo}
          sub="notes, reviews, sign-offs"
          icon={ListChecks}
          tone="over"
          onClick={() => update({ tab: "todo" })}
        />
        <KpiCard
          label="No visit booked"
          value={counts.noVisit}
          sub="active plan · book next"
          icon={CalendarX2}
          tone="watch"
          onClick={() => update({ tab: "no-visit" })}
        />
        <KpiCard
          label="Precautions"
          value={counts.precautions}
          sub="read before visiting"
          icon={TriangleAlert}
          tone="over"
          onClick={() => update({ tab: "precautions" })}
        />
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <label className="flex h-8 min-w-48 items-center gap-2 text-small text-ink-900">
            <Search className="size-4 flex-none text-ink-500" aria-hidden="true" />
            <input
              value={f.q}
              onChange={(e) => update({ q: e.target.value })}
              aria-label="Search patients by name, MRN or suburb"
              placeholder="Name, MRN, suburb"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-700"
            />
            {f.q && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => update({ q: "" })}
                className="cursor-pointer text-ink-500 hover:text-ink-900"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </label>
          <span className="text-small font-semibold text-ink-500">Program</span>
          <FilterChips
            label="Program"
            options={programOptions}
            value={f.program}
            onChange={(program) => update({ program })}
          />
          <div className="ml-auto flex flex-wrap gap-2">
            <Select
              chip
              aria-label="Therapy"
              lead={<Hand className="size-4" aria-hidden="true" />}
              value={f.therapy}
              onChange={(e) => update({ therapy: e.target.value })}
            >
              <option value="">Therapy</option>
              {uniq(rows.map((r) => r.therapy)).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
            <Select
              chip
              aria-label="Setting"
              lead={<House className="size-4" aria-hidden="true" />}
              value={f.setting}
              onChange={(e) => update({ setting: e.target.value })}
            >
              <option value="">Setting</option>
              {uniq(rows.map((r) => r.setting)).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
            <Select
              chip
              aria-label="Stage"
              value={f.stage}
              onChange={(e) => update({ stage: e.target.value })}
            >
              <option value="">Stage</option>
              {stageKinds.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <FilterChips
          label="Show"
          value={f.tab}
          onChange={(tab) => update({ tab })}
          options={tabs.map((t) => ({ id: t, label: tabLabel[t], count: tabCount(t) }))}
        />
      </div>

      <section
        aria-label="Patients"
        className="overflow-hidden rounded-card border border-border bg-surface"
      >
        {shown.length === 0 ? (
          <div className="p-5">
            <EmptyNote
              title={rows.length ? "Nobody matches." : "No patients yet."}
              action={
                rows.length ? (
                  <Button variant="secondary" size="sm" onClick={() => update(blank)}>
                    Show all
                  </Button>
                ) : undefined
              }
            >
              {rows.length
                ? "Try another filter, or show everyone."
                : "Patients appear here when you are assigned to one of their therapies."}
            </EmptyNote>
          </div>
        ) : (
          <>
            <PatientTable
              rows={onPage}
              all={shown}
              discipline={data.discipline}
              actions={actions}
              allOnPage={allOnPage}
              togglePage={togglePage}
            />
            <ul className="flex flex-col divide-y divide-border md:hidden">
              {onPage.map((r) => (
                <PatientCard key={r.id} r={r} actions={actions} />
              ))}
            </ul>
          </>
        )}
        <div className="min-h-14 border-t border-border">
          {picked.length > 0 ? (
            <div
              role="region"
              aria-label="Selected patients"
              className="flex flex-wrap items-center gap-3 bg-accent-tint px-6 py-2.5"
            >
              <span className="text-small font-semibold text-ink-900">
                {picked.length} selected
              </span>
              <Button size="sm" variant="secondary" onClick={() => setMessaging(true)}>
                <MessageCircle className="size-4" aria-hidden="true" />
                Message
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setBooking(picked)}>
                <CalendarDays className="size-4" aria-hidden="true" />
                Book next
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                Clear
              </Button>
            </div>
          ) : (
            shown.length > 0 && (
              <div className="flex items-center justify-between gap-4 px-6 py-4 text-small text-ink-500">
                <span>
                  Showing {onPage.length} of {shown.length} · sorted by next visit
                </span>
                {pages > 1 && (
                  <nav aria-label="Pages" className="flex items-center gap-1">
                    <PageLink
                      label="Previous page"
                      disabled={page === 0}
                      onClick={() => update({ page: page - 1 })}
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </PageLink>
                    {Array.from({ length: pages }, (_, i) => (
                      <PageLink
                        key={i}
                        label={`Page ${i + 1}`}
                        current={i === page}
                        onClick={() => update({ page: i })}
                      >
                        {i + 1}
                      </PageLink>
                    ))}
                    <PageLink
                      label="Next page"
                      disabled={page >= pages - 1}
                      onClick={() => update({ page: page + 1 })}
                    >
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </PageLink>
                  </nav>
                )}
              </div>
            )
          )}
        </div>
      </section>

      {booking[0] && (
        <Sheet
          title={`Book a visit for ${booking[0].name}`}
          description={
            booking.length > 1
              ? `Then ${booking.length - 1} more. Nothing is booked until you confirm each one.`
              : "At a real free time. Nothing is booked until you confirm."
          }
          onClose={() => setBooking([])}
          size="lg"
          fluid
        >
          <BookVisitPanel
            key={booking[0].id}
            patient={{ id: booking[0].id, name: booking[0].name, mrn: booking[0].mrn || null }}
            onDone={() => {
              reload();
              setBooking((b) => b.slice(1));
            }}
          />
        </Sheet>
      )}
      {messaging && (
        <MessageSheet
          rows={picked}
          onClose={() => setMessaging(false)}
          onSent={() => {
            setMessaging(false);
            setSelected(new Set());
          }}
        />
      )}
      {reading && <PrecautionSheet r={reading} onClose={() => setReading(null)} onRead={reload} />}
    </div>
  );
}

function PageLink({
  label,
  current,
  disabled,
  onClick,
  children,
}: {
  label: string;
  current?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={current ? "page" : undefined}
      disabled={disabled}
      onClick={onClick}
      className={
        current
          ? "grid h-8 min-w-7 place-items-center rounded-control font-semibold text-ink-900"
          : "grid h-8 min-w-7 cursor-pointer place-items-center rounded-control text-ink-500 hover:bg-sunken hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-40"
      }
    >
      {children}
    </button>
  );
}

/** One message to each ticked patient's own conversation. Sent only when the therapist presses Send. */
function MessageSheet({
  rows,
  onClose,
  onSent,
}: {
  rows: MyPatientRow[];
  onClose: () => void;
  onSent: () => void;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const reachable = rows.filter((r) => r.conversationId);
  const missing = rows.length - reachable.length;
  const send = async () => {
    setBusy(true);
    let sent = 0;
    for (const r of reachable) {
      try {
        await api(`/api/conversations/${r.conversationId}/messages`, { body: { body } });
        sent += 1;
      } catch {
        toast(`Couldn't send to ${r.name}`, { tone: "error" });
      }
    }
    setBusy(false);
    if (sent) {
      toast(`Message sent to ${sent} patient${sent === 1 ? "" : "s"}`);
      onSent();
    }
  };
  return (
    <Sheet
      title={`Message ${rows.length} patient${rows.length === 1 ? "" : "s"}`}
      description="Each patient gets the message in their own conversation with you."
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={busy || body.trim().length < 2 || reachable.length === 0}
            onClick={send}
          >
            Send to {reachable.length}
          </Button>
        </div>
      }
    >
      <ul className="mb-4 flex flex-wrap gap-2">
        {rows.map((r) => (
          <li
            key={r.id}
            className="rounded-tag border border-border-strong px-2.5 py-1 text-caption text-ink-700"
          >
            {r.name}
          </li>
        ))}
      </ul>
      {missing > 0 && (
        <p className="mb-3 text-small text-watch">
          {missing} of them {missing === 1 ? "has" : "have"} no conversation with you yet, so{" "}
          {missing === 1 ? "isn't" : "aren't"} included.
        </p>
      )}
      <label className="flex flex-col gap-1.5 text-small font-semibold text-ink-900">
        Message
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={5}
          className="rounded-control border border-border-strong bg-surface p-3 font-normal focus-visible:shadow-focus focus-visible:outline-none"
        />
      </label>
    </Sheet>
  );
}

/** The precaution, opened from the list; marking it read applies to the next visit. */
function PrecautionSheet({
  r,
  onClose,
  onRead,
}: {
  r: MyPatientRow;
  onClose: () => void;
  onRead: () => void;
}) {
  const p = usePrecaution(r.next?.visitId ?? null);
  return (
    <Sheet title={`${r.name}: precaution`} onClose={onClose}>
      {r.next ? (
        <PrecautionRead
          visitId={r.next.visitId}
          state={p.data ?? undefined}
          onRead={() => {
            p.reload();
            onRead();
          }}
        />
      ) : (
        <div className="rounded-card border border-over bg-over-bg p-4 text-small">
          <p className="flex items-center gap-2 font-bold text-over">
            <TriangleAlert className="size-4" aria-hidden="true" />
            Precaution
          </p>
          <p className="mt-1.5 text-ink-900">{r.safety.precaution}</p>
          <p className="mt-3 text-ink-700">Read it again when the next visit is booked.</p>
        </div>
      )}
    </Sheet>
  );
}

function MyPatientsSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <Skeleton className="h-14 w-96" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-9" />
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-[640px]" />
    </div>
  );
}

/** Patients the office has asked this therapist to take. They join the list once accepted. */
function NewRequests({ onAnswered }: { onAnswered: () => void }) {
  const { data, error, reload } = useResource<TherapistHomeDto>(
    "/api/care/therapist",
    (e) => e.type === "care" || e.type === "notification",
  );
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-40" />;
  const answered = () => {
    reload();
    onAnswered();
  };
  return (
    <section aria-label="New patient requests" className="flex flex-col gap-3">
      <h2 className="text-section font-semibold">
        Waiting for your answer · {data.requests.length}
      </h2>
      <ul className="flex flex-col gap-3">
        {data.requests.map((r) => (
          <RequestCard
            key={r.id}
            request={r}
            onDone={answered}
            // Stay on the list, where the new patient now appears.
            onAccepted={() => toast(`${r.clientName} is now in your patients`)}
          />
        ))}
      </ul>
    </section>
  );
}
