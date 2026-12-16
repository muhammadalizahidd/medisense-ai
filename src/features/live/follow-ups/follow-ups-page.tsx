"use client";

import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ListChecks,
  ListPlus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { TintCard } from "@/components/ui/kpi-card";
import { Sheet } from "@/components/ui/sheet";
import { TablePager, usePaged } from "@/components/ui/table-pager";
import { cn } from "@/lib/cn";
import { useNow, useResource } from "@/lib/live/client";
import type { TaskRow } from "@/lib/live/coord";
import {
  activeCount,
  blankFilters,
  brisbaneDay,
  cardKinds,
  dateIds,
  dateLabel,
  followUps,
  listFor,
  matches,
  ownerLabel,
  sortByDue,
  stateLabel,
  tabIds,
  urgency,
  withTab,
  type Filters,
  type FollowUp,
  type Kind,
  type Tab,
} from "@/lib/live/follow-ups";
import { mainPrograms, type Program } from "@/lib/live/program";
import { EmptyNote, ErrorNote, LiveBadge, Skeleton } from "../bits";
import { Chip, MultiPill } from "../clinical/parts";
import { NewTask, type Options } from "../coord-hub";
import { BookVisitPanel } from "../quick-book";
import { DoneSheet, DueSheet, ReassignSheet, act, asksOutcome, completeAction } from "./dialogs";
import { FollowUpFilters } from "./filters-sheet";
import { FollowUpRow, dayText, kindLook, type RowActions } from "./parts";
import { FollowUpRail, type Tip, type ViewRow } from "./rail";

const WEEK_FIRST = 5;
const VIEWS_KEY = "medisense.followups.views";
const tabLabel: Record<Tab, string> = {
  mine: "Mine",
  overdue: "Overdue",
  waiting: "Waiting on others",
  done: "Done",
  all: "All",
};
const listKeys = ["types", "from", "visits", "programs", "settings", "therapies"] as const;

type View = { id: string; label: string; tab: Tab; filters: Filters };
const builtin: View[] = [
  { id: "late", label: "My overdue", tab: "overdue", filters: withTab(blankFilters, "overdue") },
  {
    id: "calls",
    label: "Calls to make",
    tab: "mine",
    filters: { ...withTab(blankFilters, "mine"), types: ["Call"] },
  },
  {
    id: "quotes",
    label: "Equipment and quotes",
    tab: "all",
    filters: { ...blankFilters, types: ["Equipment", "Quote"], statuses: ["open"] },
  },
  {
    id: "week",
    label: "Due in 7 days",
    tab: "all",
    filters: { ...blankFilters, owner: "me", statuses: ["open"], date: "week" },
  },
];

function loadViews(): View[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(VIEWS_KEY) ?? "[]");
    return Array.isArray(raw) ? (raw as View[]) : [];
  } catch {
    return [];
  }
}

const first = (name: string) => name.split(" ")[0] ?? name;
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

type Dialog = { type: "done" | "reassign" | "due" | "book"; items: FollowUp[] };

/** Follow-ups: the therapist's tasks between visits, each with an owner and a due date. */
export function FollowUpsPage() {
  const router = useRouter();
  const { data, error, loading, reload } = useResource<{ rows: TaskRow[]; options: Options }>(
    "/api/care/coordination",
    (e) => e.type === "care",
  );
  const now = useNow();
  const [tab, setTab] = useState<Tab>("mine");
  const [f, setFilters] = useState<Filters>(() => withTab(blankFilters, "mine"));
  const [dir, setDir] = useState<"asc" | "desc">("asc");
  const [picked, setPicked] = useState<string[]>([]);
  const [weekAll, setWeekAll] = useState(false);
  const [open, setOpen] = useState({ later: false, others: false });
  const [panel, setPanel] = useState(false);
  const [creating, setCreating] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [custom, setCustom] = useState<View[]>([]);
  const [naming, setNaming] = useState<string | null>(null);

  const rows = data?.rows;
  const all = useMemo(() => (rows && now !== null ? followUps(rows, now) : []), [rows, now]);
  const list = useMemo(() => listFor(all, f, tab, now ?? 0), [all, f, tab, now]);
  const flat = useMemo(() => {
    const sorted = sortByDue(list.main, dir);
    // Finished work reads newest first.
    return tab === "done" ? sorted.reverse() : sorted;
  }, [list, dir, tab]);
  const paged = usePaged(flat, 25);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved views and the tab once
    setCustom(loadViews());
    const asked = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    if (asked && tabIds.includes(asked)) {
      setTab(asked);
      setFilters(withTab(blankFilters, asked));
    }
  }, []);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data || now === null) {
    return (
      <div className="flex flex-col gap-5" aria-busy="true">
        <Skeleton className="h-16" />
        <Skeleton className="h-56" />
        <Skeleton className="h-[520px]" />
      </div>
    );
  }

  const change = (nextTab: Tab, next: Filters) => {
    setTab(nextTab);
    setFilters(next);
    setPicked([]);
    setWeekAll(false);
    paged.reset();
    const url = new URL(window.location.href);
    url.searchParams.set("tab", nextTab);
    window.history.replaceState(null, "", url);
  };
  const goTab = (t: Tab) => change(t, withTab(f, t));
  const set = (next: Partial<Filters>) => {
    const merged = { ...f, ...next };
    // Choosing an owner or status by hand leaves the tab's preset behind.
    const retab = next.owner !== undefined || next.statuses !== undefined;
    const fits = (t: Tab) => {
      const p = withTab(merged, t);
      return p.owner === merged.owner && p.statuses.join() === merged.statuses.join();
    };
    const other = (["mine", "done"] as const).find(fits) ?? "all";
    change(!retab || fits(tab) ? tab : other, merged);
  };
  const clear = () => change("all", blankFilters);

  const mine = all.filter((i) => i.owner === "me" && i.state !== "done");
  const overdue = sortByDue(
    mine.filter((i) => i.daysLate > 0),
    "asc",
  );
  const groups = urgency(mine, now);
  const nextDue = sortByDue(
    mine.filter((i) => i.daysLate === 0 && i.dueAt !== null),
    "asc",
  )[0];
  const others = all.filter((i) => i.owner !== "me" && i.state !== "done");
  const doneWeek = all.filter(
    (i) =>
      i.task.mine &&
      i.task.status === "Completed" &&
      i.task.completedAt !== null &&
      brisbaneDay(now) - brisbaneDay(Date.parse(i.task.completedAt)) < 7,
  );
  const weekTotal = doneWeek.length + groups.overdue.length + groups.week.length;
  const oldest = overdue[0];
  const ownersText = [
    others.some((i) => i.owner === "admin") && "admin",
    others.some((i) => i.owner === "therapists") && "other therapists",
  ]
    .filter(Boolean)
    .join(", ");
  const names = [...new Set(others.map((i) => first(i.task.assignee)))];

  const countFor = (t: Tab) => {
    const x = listFor(all, withTab(f, t), t, now);
    return t === "waiting" ? x.others.length : x.main.length;
  };
  const shownCount = list.main.length + list.others.length;
  const chosen = [...list.main, ...list.others].filter(
    (i) => picked.includes(i.id) && i.canEdit && i.state !== "done",
  );

  const therapies = [...new Set(all.map((i) => i.task.discipline).filter(Boolean))].sort();
  const settings = [...new Set(all.map((i) => i.task.setting).filter(Boolean))].sort();
  const optionCount = (next: Partial<Filters>) =>
    all.filter((i) => matches(i, { ...f, ...next }, now)).length;

  // What this tab would list if the card were pressed.
  const typeCount = (k: Kind) => {
    const x = listFor(all, { ...f, types: [k] }, tab, now);
    return x.main.length + x.others.length;
  };

  const saved = () => {
    setDialog(null);
    setPicked([]);
    reload();
  };
  const actions: RowActions = {
    done: (items) => {
      if (asksOutcome(items)) setDialog({ type: "done", items });
      else void act(items, () => completeAction(""), "Marked done").then(saved);
    },
    book: (item) => setDialog({ type: "book", items: [item] }),
    reassign: (items) => setDialog({ type: "reassign", items }),
    due: (items) => setDialog({ type: "due", items }),
    reopen: (item) =>
      void act(
        [item],
        () => ({ type: "reopen", reason: "Reopened from Follow-ups" }),
        "Reopened",
      ).then(reload),
  };

  const tips: Tip[] = [];
  const calls = mine.filter((i) => i.kind === "Call");
  if (calls.length > 1)
    tips.push({
      title: `Make ${calls.length} calls in one go`,
      note: calls
        .slice(0, 3)
        .map((i) => i.task.participant ?? i.title)
        .join(", "),
      label: "Show",
      run: () => change("mine", { ...withTab(blankFilters, "mine"), types: ["Call"] }),
    });
  if (oldest)
    tips.push({
      title: `Start with: ${oldest.title}`,
      note: `${oldest.task.participant ?? "No patient"} · ${days(oldest.daysLate)} late`,
      label: "Open",
      run: () => router.push(`/therapist/coordination/${oldest.id}`),
    });

  const storeViews = (next: View[]) => {
    setCustom(next);
    window.localStorage.setItem(VIEWS_KEY, JSON.stringify(next));
  };
  const views: ViewRow[] = [...builtin, ...custom].map((v) => {
    const x = listFor(all, v.filters, v.tab, now);
    return {
      id: v.id,
      label: v.label,
      count: v.tab === "waiting" ? x.others.length : x.main.length,
      apply: () => change(v.tab, v.filters),
      ...(custom.includes(v)
        ? { remove: () => storeViews(custom.filter((c) => c.id !== v.id)) }
        : {}),
    };
  });
  const saveView = (label: string) => {
    storeViews([...custom, { id: `c${now}-${custom.length}-${label}`, label, tab, filters: f }]);
    setNaming(null);
  };

  const rowsOf = (items: FollowUp[]) =>
    items.map((i) => (
      <FollowUpRow
        key={i.id}
        item={i}
        actions={actions}
        picked={picked.includes(i.id)}
        onPick={() =>
          setPicked((p) => (p.includes(i.id) ? p.filter((x) => x !== i.id) : [...p, i.id]))
        }
      />
    ));

  const grouped = tab !== "done" && tab !== "all";
  const sorted = urgency(sortByDue(list.main, dir), now);
  const waitingRows = sortByDue(list.others, dir);
  const booking = dialog?.type === "book" ? dialog.items[0] : undefined;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="type-display text-h1 text-ink-900">Follow-ups</h1>
          <p className="mt-1 text-small text-ink-500">
            Tasks between visits · each has an owner and a due date
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LiveBadge />
          <Button variant="primary" onClick={() => setCreating(true)}>
            <ListPlus className="size-4" aria-hidden="true" /> New follow-up
          </Button>
        </div>
      </header>

      <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <TintCard
          tone="followup"
          icon={ListChecks}
          title="Open · mine"
          value={mine.length}
          caption={`${groups.overdue.length} overdue · ${groups.week.length} this week · ${groups.later.length} later`}
          next={
            <>
              <span className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                {(
                  [
                    [groups.overdue.length, "bg-over-dot"],
                    [groups.week.length, "bg-watch-dot"],
                    [groups.later.length, "bg-border-strong"],
                  ] as const
                ).map(
                  ([n, tone]) =>
                    n > 0 && <span key={tone} className={tone} style={{ flexGrow: n }} />,
                )}
              </span>
              <span className="mt-2 block">
                {nextDue?.dueAt
                  ? `Next: ${nextDue.title} · ${dayText(nextDue.dueAt)}`
                  : "Nothing else coming up"}
              </span>
            </>
          }
          action="Open mine"
          onClick={() => goTab("mine")}
        />
        <TintCard
          tone="note"
          icon={AlertTriangle}
          title="Overdue"
          value={overdue.length}
          caption={overdue.length ? "need you now" : "nothing late"}
          next={oldest ? `${oldest.title} · ${days(oldest.daysLate)}` : "All on time"}
          action="Start with the oldest"
          onClick={() => goTab("overdue")}
        />
        <TintCard
          tone="telehealth"
          icon={Clock}
          title="Waiting on others"
          value={others.length}
          caption={ownersText || "no one"}
          next={
            names.length
              ? `With ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""}`
              : "Nothing is waiting"
          }
          action="See progress"
          onClick={() => goTab("waiting")}
        />
        <TintCard
          tone="session"
          icon={CheckCircle2}
          title="Done this week"
          value={doneWeek.length}
          caption={`${weekTotal ? Math.round((doneWeek.length / weekTotal) * 100) : 0}% of this week's follow-ups`}
          next={doneWeek[0] ? `Latest: ${doneWeek[0].title}` : "Nothing closed yet"}
          action="See history"
          onClick={() => goTab("done")}
        />
      </section>

      <section
        aria-label="Task types"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
      >
        {cardKinds.map((k) => {
          const look = kindLook[k];
          const on = f.types.includes(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => set({ types: on ? [] : [k] })}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-card border bg-surface px-4 py-3 text-left hover:shadow-lift",
                on ? "border-accent-fill ring-1 ring-accent-fill" : "border-border",
              )}
            >
              <span
                className={cn(
                  "flex size-10 flex-none items-center justify-center rounded-card",
                  look.tone,
                )}
              >
                <look.icon className="size-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-h2 leading-none font-bold text-ink-900 tabular-nums">
                  {typeCount(k)}
                </span>
                <span className="block text-small font-semibold text-ink-700">{k}</span>
              </span>
            </button>
          );
        })}
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <section
            aria-label="Filters"
            className="rounded-card border border-border bg-surface p-4"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="relative flex min-w-56 flex-1 items-center">
                <span className="sr-only">Search patient, MRN or suburb</span>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 size-4 text-ink-500"
                />
                <input
                  type="search"
                  value={f.q}
                  onChange={(e) => set({ q: e.target.value })}
                  placeholder="Search patient, MRN, suburb"
                  className="h-10 w-full rounded-control border border-border-strong bg-surface pr-3 pl-9 text-small text-ink-900 placeholder:text-ink-500"
                />
              </label>
              <MultiPill
                single
                icon={Calendar}
                label={f.date ? dateLabel[f.date] : "Any date"}
                summary=""
                value={f.date ? [f.date] : []}
                active={f.date !== ""}
                onChange={(v) => set({ date: (v[0] as Filters["date"] | undefined) ?? "" })}
                options={dateIds.map((id) => ({
                  id,
                  label: dateLabel[id],
                  count: optionCount({ date: id }),
                }))}
              />
              <MultiPill
                label="Program"
                value={f.programs}
                active={f.programs.length > 0}
                onChange={(v) => set({ programs: v as Program[] })}
                options={mainPrograms.map((id) => ({
                  id,
                  label: id,
                  count: optionCount({ programs: [id] }),
                }))}
              />
              <MultiPill
                label="Setting"
                value={f.settings}
                active={f.settings.length > 0}
                onChange={(v) => set({ settings: v })}
                options={settings.map((id) => ({
                  id,
                  label: id,
                  count: optionCount({ settings: [id] }),
                }))}
              />
              <MultiPill
                label="Therapy"
                value={f.therapies}
                active={f.therapies.length > 0}
                onChange={(v) => set({ therapies: v })}
                options={therapies.map((id) => ({
                  id,
                  label: id,
                  count: optionCount({ therapies: [id] }),
                }))}
              />
              <Button onClick={() => setPanel(true)}>
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                Filters
                {activeCount(f) > 0 && (
                  <span className="min-w-5 rounded-full bg-select px-1.5 text-center text-caption font-bold text-on-select">
                    {activeCount(f)}
                  </span>
                )}
              </Button>
              <MultiPill
                single
                label="Saved views"
                summary=""
                value={[]}
                active={false}
                onChange={(v) => views.find((x) => x.id === v[0])?.apply()}
                options={views.map((v) => ({ id: v.id, label: v.label, count: v.count }))}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {f.owner !== "anyone" && (
                  <Chip label="Owner" onRemove={() => set({ owner: "anyone" })}>
                    Owner: {ownerLabel[f.owner].toLowerCase()}
                  </Chip>
                )}
                {f.statuses.map((s) => (
                  <Chip
                    key={s}
                    label={stateLabel[s]}
                    onRemove={() => set({ statuses: f.statuses.filter((x) => x !== s) })}
                  >
                    Status: {stateLabel[s].toLowerCase()}
                  </Chip>
                ))}
                {f.date && (
                  <Chip label="Date" onRemove={() => set({ date: "" })}>
                    {dateLabel[f.date]}
                  </Chip>
                )}
                {listKeys.flatMap((key) =>
                  f[key].map((v) => (
                    <Chip
                      key={`${key}${v}`}
                      label={v}
                      onRemove={() => set({ [key]: f[key].filter((x) => x !== v) })}
                    >
                      {v}
                    </Chip>
                  )),
                )}
              </div>
              <p className="text-small text-ink-500">
                Showing <b className="text-ink-900">{shownCount}</b> ·{" "}
                <button
                  type="button"
                  onClick={clear}
                  className="cursor-pointer font-semibold text-accent hover:underline"
                >
                  Clear all
                </button>
              </p>
            </div>
            <div role="tablist" aria-label="Follow-ups" className="mt-3 flex flex-wrap gap-2">
              {tabIds.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => goTab(t)}
                  className={cn(
                    "inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-small font-semibold",
                    tab === t
                      ? "border-select bg-select text-on-select"
                      : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
                  )}
                >
                  {tabLabel[t]}
                  <span className="tabular-nums">{countFor(t)}</span>
                </button>
              ))}
            </div>
          </section>

          {chosen.length > 0 && (
            <div
              role="status"
              className="sticky top-(--topbar-h) z-20 flex flex-wrap items-center gap-2 rounded-card border border-accent-fill bg-accent-tint px-4 py-3"
            >
              <p className="mr-auto text-small font-semibold text-ink-900">
                {chosen.length} selected
              </p>
              <Button size="sm" variant="primary" onClick={() => actions.done(chosen)}>
                Mark done
              </Button>
              <Button size="sm" onClick={() => actions.reassign(chosen)}>
                Reassign
              </Button>
              <Button size="sm" onClick={() => actions.due(chosen)}>
                Change due date
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPicked([])}>
                Clear
              </Button>
            </div>
          )}

          {shownCount === 0 ? (
            <EmptyNote title="No follow-ups match these filters.">
              <Button className="mt-2" onClick={clear}>
                Clear all
              </Button>
            </EmptyNote>
          ) : (
            <section className="overflow-hidden rounded-card border border-border bg-surface">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] border-collapse text-left">
                  <thead className="bg-sunken label-caps text-ink-500">
                    <tr>
                      <th className="pl-5">
                        <span className="sr-only">Select</span>
                      </th>
                      <th className="px-3 py-3">Follow-up</th>
                      <th className="px-3">Patient</th>
                      <th className="px-3">Came from</th>
                      <th className="px-3">Owner</th>
                      <th className="px-3" aria-sort={dir === "asc" ? "ascending" : "descending"}>
                        <button
                          type="button"
                          onClick={() => setDir((d) => (d === "asc" ? "desc" : "asc"))}
                          className="cursor-pointer label-caps"
                        >
                          Due {dir === "asc" ? "↑" : "↓"}
                        </button>
                      </th>
                      <th className="pr-5">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  {grouped ? (
                    <>
                      {sorted.overdue.length > 0 && (
                        <Group title="Overdue" tone="text-over" count={sorted.overdue.length}>
                          {rowsOf(sorted.overdue)}
                        </Group>
                      )}
                      {sorted.week.length > 0 && (
                        <Group title="Due this week" count={sorted.week.length}>
                          {rowsOf(weekAll ? sorted.week : sorted.week.slice(0, WEEK_FIRST))}
                          {!weekAll && sorted.week.length > WEEK_FIRST && (
                            <tr className="border-t border-border">
                              <td colSpan={7} className="px-5 py-3">
                                <button
                                  type="button"
                                  onClick={() => setWeekAll(true)}
                                  className="cursor-pointer text-small font-semibold text-accent hover:underline"
                                >
                                  Show {sorted.week.length - WEEK_FIRST} more
                                </button>
                              </td>
                            </tr>
                          )}
                        </Group>
                      )}
                      {sorted.later.length > 0 && (
                        <Group
                          title="Later"
                          count={sorted.later.length}
                          open={open.later}
                          onToggle={() => setOpen((o) => ({ ...o, later: !o.later }))}
                        >
                          {rowsOf(sorted.later)}
                        </Group>
                      )}
                      {waitingRows.length > 0 && (
                        <Group
                          title="Waiting on others"
                          tone="text-available"
                          note={[...new Set(waitingRows.map((i) => first(i.task.assignee)))]
                            .slice(0, 4)
                            .join(", ")}
                          count={waitingRows.length}
                          open={open.others || tab === "waiting"}
                          {...(tab === "waiting"
                            ? {}
                            : { onToggle: () => setOpen((o) => ({ ...o, others: !o.others })) })}
                        >
                          {rowsOf(waitingRows)}
                        </Group>
                      )}
                    </>
                  ) : (
                    <tbody>{rowsOf(paged.rows)}</tbody>
                  )}
                </table>
              </div>
              <div className="border-t border-border px-4 py-3 text-small text-ink-500">
                {grouped ? (
                  "Tick a box to select · Done closes · ⋯ = reassign, change date, open patient"
                ) : (
                  <TablePager {...paged.pager} noun="follow-ups" />
                )}
              </div>
            </section>
          )}
        </div>

        <FollowUpRail
          tips={tips}
          suggested={data.rows.filter(
            (r) => r.suggestion === "pending" && !/reassess/i.test(r.title),
          )}
          onDecided={reload}
          views={views}
          onSaveView={saveView}
          naming={naming}
          setNaming={setNaming}
        />
      </div>

      {panel && (
        <FollowUpFilters
          filters={f}
          set={set}
          therapies={therapies}
          settings={settings}
          selected={activeCount(f)}
          results={shownCount}
          onSave={() => {
            setPanel(false);
            setNaming("");
          }}
          onClear={clear}
          onClose={() => setPanel(false)}
        />
      )}
      {dialog?.type === "done" && (
        <DoneSheet items={dialog.items} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {dialog?.type === "reassign" && (
        <ReassignSheet items={dialog.items} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {dialog?.type === "due" && (
        <DueSheet items={dialog.items} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {booking?.task.clientId && (
        <Sheet
          title="Book the visit"
          description={booking.title}
          size="lg"
          onClose={() => setDialog(null)}
        >
          <BookVisitPanel
            patient={{
              id: booking.task.clientId,
              name: booking.task.participant ?? "",
              mrn: booking.task.participantId || null,
            }}
            onDone={() => {
              void act([booking], () => completeAction("Visit booked."), "Follow-up closed").then(
                saved,
              );
            }}
          />
        </Sheet>
      )}
      {creating && (
        <NewTask
          options={data.options}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            reload();
          }}
        />
      )}
    </div>
  );
}

/** One urgency group: a heading row, which folds the group when it can. */
function Group({
  title,
  count,
  tone = "text-ink-700",
  note,
  open = true,
  onToggle,
  children,
}: {
  title: string;
  count: number;
  tone?: string;
  note?: string;
  open?: boolean;
  onToggle?: () => void;
  children: ReactNode;
}) {
  const Arrow = open ? ChevronDown : ChevronRight;
  const text = (
    <span className={cn("flex items-center gap-2 text-small font-bold", tone)}>
      {onToggle && <Arrow className="size-4" aria-hidden="true" />}
      {title} · {count}
      {note && <span className="font-normal text-ink-500">{note}</span>}
    </span>
  );
  return (
    <tbody>
      <tr className="border-t border-border bg-sunken/60">
        <th colSpan={7} scope="rowgroup" className="px-5 py-2.5 text-left">
          {onToggle ? (
            <button
              type="button"
              aria-expanded={open}
              onClick={onToggle}
              className="cursor-pointer"
            >
              {text}
            </button>
          ) : (
            text
          )}
        </th>
      </tr>
      {open && children}
    </tbody>
  );
}
