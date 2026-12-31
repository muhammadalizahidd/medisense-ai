"use client";

import {
  Calendar,
  ChevronDown,
  ChevronRight,
  ListPlus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { TablePager, usePaged } from "@/components/ui/table-pager";
import { cn } from "@/lib/cn";
import { useNow, useResource, useSession } from "@/lib/live/client";
import type { TaskRow } from "@/lib/live/coord";
import {
  activeCount,
  blankFilters,
  brisbaneDay,
  dateIds,
  dateLabel,
  followUpOf,
  followUps,
  kinds,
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
  type Tab,
} from "@/lib/live/follow-ups";
import { mainPrograms, type Program } from "@/lib/live/program";
import { EmptyNote, ErrorNote, LiveBadge, Skeleton } from "../bits";
import { Chip, MultiPill } from "../clinical/parts";
import { BookVisitPanel } from "../quick-book";
import { TaskCards } from "./cards";
import { DoneSheet, DueSheet, ReassignSheet, act, finishAction } from "./dialogs";
import { FollowUpFilters } from "./filters-sheet";
import { NewTaskSheet } from "./new-task-sheet";
import type { TaskOptions } from "./options";
import { FollowUpRow, Tick, type RowActions } from "./parts";
import { FollowUpRail, type Tip, type ViewRow } from "./rail";
import { TaskSheet } from "./task-sheet";

const WEEK_FIRST = 5;
const VIEWS_KEY = "medisense.tasks.views";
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
  {
    id: "calls",
    label: "Calls to make today",
    tab: "mine",
    filters: { ...withTab(blankFilters, "mine"), types: ["Call", "Check-in call"], date: "today" },
  },
  {
    id: "ndis",
    label: "Overdue NDIS",
    tab: "overdue",
    filters: { ...withTab(blankFilters, "overdue"), programs: ["NDIS"] },
  },
  {
    id: "equipment",
    label: "Equipment · Workers Comp",
    tab: "all",
    filters: { ...blankFilters, types: ["Equipment request"], programs: ["Workers Comp"] },
  },
  {
    id: "telehealth",
    label: "Telehealth patients",
    tab: "all",
    filters: { ...blankFilters, settings: ["Telehealth"] },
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

type Dialog = { type: "done" | "reassign" | "due" | "book"; items: FollowUp[] };

/** Tasks: the therapist's to-dos between visits, each with an owner and a due date. */
export function FollowUpsPage() {
  const { user } = useSession();
  const { data, error, loading, reload } = useResource<{ rows: TaskRow[]; options: TaskOptions }>(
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
  const [creating, setCreating] = useState<{ from?: FollowUp } | null>(null);
  const [viewing, setViewing] = useState<{ id: string; start: "view" | "finish" } | null>(null);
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
    const query = new URLSearchParams(window.location.search);
    const linked = query.get("task");
    if (linked) setViewing({ id: linked, start: "view" });
    const asked = query.get("tab") as Tab | null;
    if (asked && tabIds.includes(asked)) {
      setTab(asked);
      setFilters(withTab(blankFilters, asked));
    }
  }, []);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data || now === null || !user) {
    return (
      <div className="flex flex-col gap-5" aria-busy="true">
        <Skeleton className="h-16" />
        <Skeleton className="h-28" />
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
  const others = all.filter((i) => i.owner !== "me" && i.state !== "done");
  const doneWeek = all.filter(
    (i) =>
      i.task.mine &&
      i.task.status === "Completed" &&
      i.task.completedAt !== null &&
      brisbaneDay(now) - brisbaneDay(Date.parse(i.task.completedAt)) < 7,
  );
  const byType = kinds
    .map((kind) => ({ kind, count: mine.filter((i) => i.kind === kind).length }))
    .filter((t) => t.count > 0 || f.types.includes(t.kind))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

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

  const saved = () => {
    setDialog(null);
    setPicked([]);
    reload();
  };
  const actions: RowActions = {
    done: (items) => {
      const one = items.length === 1 ? items[0] : undefined;
      if (one) setViewing({ id: one.id, start: "finish" });
      else setDialog({ type: "done", items });
    },
    book: (item) => setDialog({ type: "book", items: [item] }),
    reassign: (items) => setDialog({ type: "reassign", items }),
    due: (items) => setDialog({ type: "due", items }),
    reopen: (item) =>
      void act([item], () => ({ type: "reopen", reason: "Reopened from Tasks" }), "Reopened").then(
        reload,
      ),
  };

  const tips: Tip[] = [];
  const calls = mine.filter((i) => i.kind === "Call" || i.kind === "Check-in call");
  if (calls.length > 1)
    tips.push({
      title: `Group your ${calls.length} calls`,
      note: [...new Set(calls.map((i) => i.task.participant ?? i.title))].slice(0, 3).join(", "),
      label: "Plan",
      run: () =>
        change("mine", { ...withTab(blankFilters, "mine"), types: ["Call", "Check-in call"] }),
    });
  const seenThisWeek = new Set(
    data.options.participants
      .filter((p) => p.nextVisit && brisbaneDay(Date.parse(p.nextVisit)) - brisbaneDay(now) < 7)
      .map((p) => p.clientId),
  );
  const atVisit = overdue.filter((i) => i.task.clientId && seenThisWeek.has(i.task.clientId));
  if (atVisit.length)
    tips.push({
      title: `${atVisit.length} overdue ${atVisit.length === 1 ? "item matches a visit" : "items match visits"} this week`,
      note: "Do them at the visit and change the due date",
      label: "Review",
      run: () => actions.due(atVisit),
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
        onOpen={() => setViewing({ id: i.id, start: "view" })}
      />
    ));

  const grouped = tab !== "done" && tab !== "all";
  const sorted = urgency(sortByDue(list.main, dir), now);
  const waitingRows = sortByDue(list.others, dir);
  const booking = dialog?.type === "book" ? dialog.items[0] : undefined;
  const opened = viewing
    ? (all.find((i) => i.id === viewing.id) ??
      data.rows.filter((r) => r.id === viewing.id).map((r) => followUpOf(r, now))[0])
    : undefined;
  const selectable = [...list.main, ...list.others].filter((i) => i.canEdit && i.state !== "done");

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <PageTitle className="text-title font-bold text-ink-900">Tasks</PageTitle>
          <p className="mt-1 text-small text-ink-500">
            Things to do between visits · each has an owner and a due date
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LiveBadge />
          <Button variant="primary" onClick={() => setCreating({})}>
            <ListPlus className="size-4" aria-hidden="true" /> New task
          </Button>
        </div>
      </header>

      <TaskCards
        open={mine.length}
        overdue={overdue}
        week={groups.week.length}
        later={groups.later.length}
        others={others}
        done={doneWeek.length}
        weekTotal={doneWeek.length + groups.overdue.length + groups.week.length}
        types={byType}
        typeTotal={mine.length}
        chosenTypes={f.types}
        onTab={goTab}
        onType={(k) => set({ types: f.types.includes(k) ? [] : [k] })}
      />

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
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label="Tasks" className="flex flex-wrap gap-2">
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
                  {t === "mine" ? "Mine · open" : tabLabel[t]}
                  {t !== "done" && t !== "all" && (
                    <span className="tabular-nums">{countFor(t)}</span>
                  )}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setDir((d) => (d === "asc" ? "desc" : "asc"))}
              className="cursor-pointer text-small font-semibold text-ink-700 hover:text-accent"
            >
              Sort: Due date {dir === "asc" ? "↑" : "↓"}
            </button>
          </div>

          {chosen.length > 0 && (
            <div
              role="status"
              className="sticky top-(--topbar-h) z-20 flex flex-wrap items-center gap-2 rounded-card bg-select px-4 py-3 text-on-select"
            >
              <p className="mr-2 text-small font-bold">{chosen.length} selected</p>
              {(
                [
                  ["Mark done", actions.done],
                  ["Reassign", actions.reassign],
                  ["Change due date", actions.due],
                ] as const
              ).map(([label, run]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => run(chosen)}
                  className="h-9 cursor-pointer rounded-control border border-current/30 px-3.5 text-small font-semibold hover:bg-current/10"
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPicked([])}
                className="ml-auto cursor-pointer text-small font-semibold hover:underline"
              >
                Clear
              </button>
            </div>
          )}

          {shownCount === 0 ? (
            <EmptyNote title="No tasks match these filters.">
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
                        <Tick
                          label="Select all"
                          checked={selectable.length > 0 && chosen.length === selectable.length}
                          onChange={() =>
                            setPicked(
                              chosen.length === selectable.length
                                ? []
                                : selectable.map((i) => i.id),
                            )
                          }
                        />
                      </th>
                      <th className="px-3 py-3">Task</th>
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
                        <Group
                          title="Overdue"
                          tone="text-over"
                          note="always shown in full"
                          count={sorted.overdue.length}
                        >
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
                                  Show {sorted.week.length - WEEK_FIRST} more due this week
                                </button>
                                <span className="float-right text-small text-ink-500">
                                  showing {WEEK_FIRST} of {sorted.week.length}
                                </span>
                              </td>
                            </tr>
                          )}
                        </Group>
                      )}
                      {sorted.later.length > 0 && (
                        <Group
                          title="Later"
                          note="after this week"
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
                          note={[...new Set(waitingRows.map((i) => i.task.assignee))]
                            .slice(0, 3)
                            .map(
                              (n) =>
                                `${n.split(" ")[0]} ${waitingRows.filter((i) => i.task.assignee === n).length}`,
                            )
                            .join(" · ")}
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
                  "Tick the circle or press Done · click a row to open the task · ⋯ = reassign, change date"
                ) : (
                  <TablePager {...paged.pager} noun="tasks" />
                )}
              </div>
            </section>
          )}
        </div>

        <FollowUpRail
          tips={tips}
          onAdd={(r) => setCreating({ from: followUpOf(r, now) })}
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
      {opened && viewing && (
        <TaskSheet
          key={opened.id + viewing.start}
          item={opened}
          start={viewing.start}
          me={user}
          options={data.options}
          onClose={() => setViewing(null)}
          onChanged={reload}
          onReassign={() => actions.reassign([opened])}
          onDue={() => actions.due([opened])}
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
              void act([booking], () => finishAction("Done", "Visit booked."), "Task closed").then(
                saved,
              );
            }}
          />
        </Sheet>
      )}
      {creating && (
        <NewTaskSheet
          options={data.options}
          me={user}
          from={creating.from}
          onClose={() => setCreating(null)}
          onCreated={() => {
            setCreating(null);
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
    <span className={cn("flex w-full items-center gap-2 text-small font-bold", tone)}>
      {onToggle && <Arrow className="size-4" aria-hidden="true" />}
      {title} · {count}
      {note && <span className="font-normal text-ink-500">{note}</span>}
      {onToggle && !open && <span className="ml-auto text-accent">Show {count}</span>}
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
              className="w-full cursor-pointer"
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
