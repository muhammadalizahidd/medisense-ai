"use client";

import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Hand,
  Layers,
  Lock,
  Search,
  SlidersHorizontal,
  Stethoscope,
  type LucideIcon,
  Bookmark,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { RuleMark } from "@/components/ai/provenance";
import { Button, ButtonLink } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/cn";
import type { AssessRow } from "@/lib/live/assess";
import type { DocRow } from "@/lib/live/docs";
import { docsToFinish } from "@/lib/live/workspace-counts";
import {
  activeCount,
  buildClinical,
  builtinViews,
  dateIds,
  dateLabel,
  defaultFilters,
  groupItems,
  matchItems,
  needLine,
  pool,
  sortItems,
  statusIds,
  statusLabel,
  therapyShort,
  workLabel,
  workPlural,
  workTypes,
  type ClinicalTeamDto,
  type Filters,
  type GroupBy,
  type WorkItem,
  type WorkType,
} from "@/lib/live/clinical-list";
import { useNow, useResource } from "@/lib/live/client";
import type { MyPatientsDto } from "@/lib/live/my-patients";
import { mainPrograms, type Program } from "@/lib/live/program";
import type { ReportRow } from "@/lib/live/progress";
import type { SessionRow } from "@/lib/live/sessions";
import type { PlanRow } from "@/lib/live/tplan";
import { EmptyNote, ErrorNote, LiveBadge, Skeleton } from "../bits";
import { FiltersSheet } from "./filters-sheet";
import { NewAssessment } from "./new-assessment";
import { Chip, ItemRow, MultiPill, workLook } from "./parts";

const FIRST = 10;
const SETTINGS = ["Home", "School", "Community", "Telehealth"];
const VIEWS_KEY = "medisense.clinical.views";

type Custom = { id: string; label: string; filters: Filters };

function loadViews(): Custom[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(VIEWS_KEY) ?? "[]");
    return Array.isArray(raw) ? (raw as Custom[]) : [];
  } catch {
    return [];
  }
}

/** Clinical: the therapist's one list of clinical work, led by what to do next and what is late. */
export function ClinicalPage() {
  const now = useNow() ?? 0;
  const sessions = useResource<{ rows: SessionRow[] }>("/api/care/sessions");
  const assess = useResource<{ rows: AssessRow[] }>("/api/care/assessments");
  const plans = useResource<{ rows: PlanRow[] }>("/api/care/plans");
  const progress = useResource<{ reports: ReportRow[] }>("/api/care/progress");
  const patients = useResource<MyPatientsDto>("/api/care/therapist/patients");
  const team = useResource<ClinicalTeamDto>("/api/care/therapist/clinical-team");
  const docs = useResource<{ rows: DocRow[] }>("/api/care/documentation", (e) => e.type === "care");
  const lateDocs = docsToFinish(docs.data?.rows ?? []).filter((r) => r.lateDays > 0);

  const [state, setState] = useState<Filters | null>(null);
  const [limit, setLimit] = useState(FIRST);
  const [panel, setPanel] = useState(false);
  const [adding, setAdding] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [custom, setCustom] = useState<Custom[]>([]);
  const [naming, setNaming] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved views once after mount
    setCustom(loadViews());
  }, []);

  const ready = Boolean(
    sessions.data && assess.data && plans.data && progress.data && patients.data,
  );
  const list = useMemo(
    () =>
      ready && now
        ? buildClinical({
            sessions: sessions.data?.rows ?? [],
            assessments: assess.data?.rows ?? [],
            plans: plans.data?.rows ?? [],
            reports: progress.data?.reports ?? [],
            patients: patients.data?.rows ?? [],
            team: team.data?.rows ?? [],
            now,
          })
        : null,
    [ready, now, sessions.data, assess.data, plans.data, progress.data, patients.data, team.data],
  );

  const failed = sessions.error ?? assess.error ?? plans.error ?? progress.error ?? patients.error;
  if (failed && !ready)
    return (
      <ErrorNote
        message={failed}
        onRetry={() => {
          sessions.reload();
          assess.reload();
          plans.reload();
          progress.reload();
          patients.reload();
        }}
      />
    );
  if (!list) return <ClinicalSkeleton />;

  const own = list.therapy;
  const f = state ?? defaultFilters(own);
  const set = (next: Partial<Filters>) => {
    setState({ ...f, ...next });
    setLimit(FIRST);
  };
  const clear = () => {
    setState(defaultFilters(own));
    setLimit(FIRST);
  };

  const all = pool(list, f);
  // Cards, tabs, filter options and saved views all count through matchItems, so they never disagree.
  const inTabs = matchItems(all, f, now, ["tab"]);
  const byType = (t: WorkType) => inTabs.filter((i) => i.type === t);
  const shown = sortItems(matchItems(all, f, now), f.sort);
  const groups = groupItems(shown, f.group, own, now);
  const late = shown.filter((i) => i.statuses.includes("late")).length;

  const everything = [...list.mine, ...list.team];
  const counts = {
    types: (id: WorkType) => matchItems(all, { ...f, types: [id], tab: "all" }, now).length,
    statuses: (id: (typeof statusIds)[number]) =>
      matchItems(all, { ...f, statuses: [id], tab: "all" }, now).length,
    programs: (id: Program) => matchItems(all, { ...f, programs: [id], tab: "all" }, now).length,
    settings: (id: string) => matchItems(all, { ...f, settings: [id], tab: "all" }, now).length,
    date: (id: (typeof dateIds)[number]) =>
      matchItems(all, { ...f, date: id, tab: "all" }, now).length,
    anyDate: () => matchItems(all, { ...f, date: "", tab: "all" }, now).length,
    therapies: (id: string) =>
      matchItems(
        everything.filter((i) => i.therapy === id),
        { ...f, owner: "me" },
        now,
        ["therapies"],
      ).length,
    owner: (id: "me" | "shared") =>
      matchItems(id === "me" ? list.mine : list.team, { ...f, owner: id }, now, ["therapies"])
        .length,
  };

  const teamChips = [
    ...list.team
      .reduce((m, i) => {
        const k = `${i.therapy}|${i.therapist}`;
        const prev = m.get(k);
        m.set(k, { therapy: i.therapy, therapist: i.therapist, n: (prev?.n ?? 0) + 1 });
        return m;
      }, new Map<string, { therapy: string; therapist: string; n: number }>())
      .values(),
  ];
  const therapyOptions = [
    { id: own, label: `${therapyShort(own)}`, therapist: "you" },
    ...[...new Map(list.team.map((i) => [i.therapy, i.therapist])).entries()].map(
      ([id, therapist]) => ({
        id,
        label: therapyShort(id),
        therapist,
      }),
    ),
  ];

  const viewFilters = (apply: (x: Filters) => Filters) => apply(defaultFilters(own));
  const viewCount = (x: Filters) => matchItems(pool(list, x), x, now).length;
  const saveView = (label: string) => {
    const next = [...custom, { id: `c${Date.now()}`, label, filters: f }];
    setCustom(next);
    window.localStorage.setItem(VIEWS_KEY, JSON.stringify(next));
    setNaming(null);
  };

  const hidden = shown.slice(limit);
  const suggestions = buildSuggestions(list.mine, set, lateDocs);
  const blocked = list.mine.filter((i) => i.blocker);
  const active = activeCount(f, own);

  // The first rows across all groups show; the rest wait behind "Show more".
  const visibleGroups = groups
    .map((g, n) => {
      const before = groups.slice(0, n).reduce((sum, x) => sum + x.items.length, 0);
      return { g, visible: g.items.slice(0, Math.max(0, limit - before)) };
    })
    .filter((x) => x.visible.length > 0);
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-title font-bold text-ink-900">Clinical</h1>
          <p className="mt-1 text-small text-ink-500">
            Assessments, sessions, plans, reviews, discharges and reports · your therapy only can be
            edited
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <LiveBadge />
          <Segmented
            label="Whose work"
            value={f.owner}
            onChange={(owner) => set({ owner, tab: "all" })}
            options={[
              { id: "me", label: "My work" },
              { id: "shared", label: "My patients' team" },
            ]}
          />
          <Button variant="primary" onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden="true" /> New assessment
          </Button>
        </div>
      </header>

      <section
        aria-label="Work types"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
      >
        {workTypes.map((t) => {
          const items = byType(t);
          const look = workLook[t];
          const on = f.tab === t;
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              onClick={() => set({ tab: on ? "all" : t })}
              className={cn(
                "flex cursor-pointer items-center gap-3.5 rounded-card border bg-surface px-4 py-3.5 text-left transition-[border-color,box-shadow] duration-(--duration-fast) hover:shadow-lift",
                on ? "border-accent-fill ring-1 ring-accent-fill" : "border-border",
              )}
            >
              <span
                className={cn(
                  "flex size-11 flex-none items-center justify-center rounded-card",
                  look.card,
                )}
              >
                <look.icon className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    "block text-h2 leading-none font-bold tabular-nums",
                    look.card.split(" ")[1],
                  )}
                >
                  {items.length}
                </span>
                <span className="mt-0.5 block text-small font-semibold text-ink-900">
                  {workPlural[t]}
                </span>
                <span className="block truncate text-caption text-ink-500">{needLine(items)}</span>
              </span>
            </button>
          );
        })}
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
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
                label="Date"
                summary={f.date ? dateLabel[f.date] : "Any date"}
                value={f.date ? [f.date] : []}
                active={f.date !== ""}
                onChange={(v) => set({ date: (v[0] as Filters["date"] | undefined) ?? "" })}
                options={dateIds.map((id) => ({
                  id,
                  label: dateLabel[id],
                  count: counts.date(id),
                }))}
              />
              <MultiPill
                icon={Layers}
                label="Work type"
                value={f.types}
                active={f.types.length > 0}
                onChange={(v) => set({ types: v as WorkType[], tab: "all" })}
                options={workTypes.map((id) => ({
                  id,
                  label: workLabel[id],
                  count: counts.types(id),
                }))}
              />
              <MultiPill
                icon={Stethoscope}
                label="Therapy"
                summary={
                  f.therapies.length === 1
                    ? `${therapyShort(f.therapies[0] ?? own)}`
                    : `${f.therapies.length || "Any"}`
                }
                value={f.therapies}
                active={f.therapies.length !== 1 || f.therapies[0] !== own}
                onChange={(v) => set({ therapies: v })}
                options={therapyOptions.map((t) => ({
                  id: t.id,
                  label: t.label,
                  note: t.id === own ? "yours" : "view only",
                  count: counts.therapies(t.id),
                }))}
              />
              <MultiPill
                label="Program"
                value={f.programs}
                active={f.programs.length > 0}
                onChange={(v) => set({ programs: v as Program[] })}
                options={mainPrograms.map((id) => ({ id, label: id, count: counts.programs(id) }))}
              />
              <MultiPill
                label="Setting"
                value={f.settings}
                active={f.settings.length > 0}
                onChange={(v) => set({ settings: v })}
                options={SETTINGS.map((id) => ({ id, label: id, count: counts.settings(id) }))}
              />
              <MultiPill
                label="Status"
                value={f.statuses}
                active={f.statuses.length > 0}
                onChange={(v) => set({ statuses: v as Filters["statuses"] })}
                options={statusIds.map((id) => ({
                  id,
                  label: statusLabel[id],
                  count: counts.statuses(id),
                }))}
              />
              <button
                type="button"
                onClick={() => setPanel(true)}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-control bg-select px-4 text-small font-semibold text-on-select hover:bg-select-hover"
              >
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                Filters
                {active > 0 && (
                  <span className="min-w-5 rounded-full bg-surface px-1.5 text-center text-caption font-bold text-ink-900">
                    {active}
                  </span>
                )}
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {f.owner === "me" &&
                  f.therapies.map((t) => (
                    <Chip
                      key={t}
                      label={`Therapy ${t}`}
                      onRemove={() => set({ therapies: f.therapies.filter((x) => x !== t) })}
                    >
                      Therapy: {t}
                    </Chip>
                  ))}
                {f.owner === "shared" && (
                  <Chip label="Owner" onRemove={() => set({ owner: "me" })}>
                    Owner: shared with me
                  </Chip>
                )}
                {f.date && (
                  <Chip label="Date" onRemove={() => set({ date: "" })}>
                    Date: {dateLabel[f.date]}
                  </Chip>
                )}
                {f.types.map((t) => (
                  <Chip
                    key={t}
                    label={workLabel[t]}
                    onRemove={() => set({ types: f.types.filter((x) => x !== t) })}
                  >
                    {workLabel[t]}
                  </Chip>
                ))}
                {f.statuses.map((s) => (
                  <Chip
                    key={s}
                    label={statusLabel[s]}
                    onRemove={() => set({ statuses: f.statuses.filter((x) => x !== s) })}
                  >
                    {statusLabel[s]}
                  </Chip>
                ))}
                {f.programs.map((p) => (
                  <Chip
                    key={p}
                    label={p}
                    onRemove={() => set({ programs: f.programs.filter((x) => x !== p) })}
                  >
                    {p}
                  </Chip>
                ))}
                {f.settings.map((s) => (
                  <Chip
                    key={s}
                    label={s}
                    onRemove={() => set({ settings: f.settings.filter((x) => x !== s) })}
                  >
                    {s}
                  </Chip>
                ))}
              </div>
              <p className="flex flex-wrap items-center gap-x-2 text-small text-ink-500">
                Showing <b className="text-ink-900">{shown.length}</b> ·{" "}
                <button
                  type="button"
                  onClick={clear}
                  className="cursor-pointer font-semibold text-accent hover:underline"
                >
                  Clear all
                </button>
                <span aria-hidden="true">·</span>
                <PlainPick
                  label="Group by"
                  value={f.group}
                  onChange={(group) => set({ group })}
                  options={[
                    { id: "therapy", label: "Therapy" },
                    { id: "type", label: "Work type" },
                    { id: "patient", label: "Patient" },
                    { id: "due", label: "Due" },
                  ]}
                />
                <span aria-hidden="true">·</span>
                <PlainPick
                  label="Sort"
                  value={f.sort}
                  onChange={(sort) => set({ sort })}
                  options={[
                    { id: "due", label: "Due" },
                    { id: "patient", label: "Patient" },
                    { id: "visit", label: "Visit date" },
                  ]}
                />
              </p>
            </div>
            <div
              role="tablist"
              aria-label="Work type"
              className="mt-3 flex flex-wrap items-center gap-2"
            >
              {(["all", ...workTypes] as const).map((t) => {
                const n = t === "all" ? inTabs.length : byType(t).length;
                const on = f.tab === t;
                return (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => set({ tab: t })}
                    className={cn(
                      "inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-small font-semibold transition-colors",
                      on
                        ? "border-select bg-select text-on-select"
                        : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
                    )}
                  >
                    {t === "all" ? "All" : workPlural[t]}
                    <span className="tabular-nums">{n}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {shown.length === 0 ? (
            <div className="rounded-card border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
              <p className="text-body text-ink-700">
                {f.owner === "shared"
                  ? "No other therapist has work on your patients right now."
                  : "No work matches these filters."}
              </p>
              <Button className="mt-3" onClick={clear}>
                Clear all
              </Button>
            </div>
          ) : (
            <section className="overflow-hidden rounded-card border border-border bg-surface">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] border-collapse text-left">
                  {visibleGroups.map(({ g, visible }) => {
                    const lateIn = g.items.filter((i) => i.statuses.includes("late")).length;
                    return (
                      <GroupBlock
                        key={g.key}
                        title={g.title}
                        mine={g.mine}
                        by={f.group}
                        count={g.items.length}
                        late={lateIn}
                        sample={g.items[0]}
                      >
                        {visible.map((i) => (
                          <ItemRow key={i.id} item={i} />
                        ))}
                      </GroupBlock>
                    );
                  })}
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3.5 text-small">
                {hidden.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setLimit((n) => n + 20)}
                    className="cursor-pointer text-left font-semibold text-accent hover:underline"
                  >
                    Show {hidden.length} more ·{" "}
                    {hidden
                      .slice(0, 4)
                      .map((i) => `${i.patient.split(" ")[0]} ${workLabel[i.type].toLowerCase()}`)
                      .join(", ")}
                    {hidden.length > 4 ? "…" : ""}
                  </button>
                ) : (
                  <span className="text-ink-500">
                    That is everything{late ? ` · ${late} late` : ""}
                  </span>
                )}
                <span className="text-ink-500">
                  showing {Math.min(limit, shown.length)} of {shown.length}
                </span>
              </div>
            </section>
          )}

          {f.owner === "me" && (
            <section className="rounded-card border border-border bg-surface">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                <span className="flex size-10 flex-none items-center justify-center rounded-card bg-sunken text-ink-700">
                  <Lock className="size-5" aria-hidden="true" />
                </span>
                <h2 className="text-section font-semibold text-ink-900">
                  Team therapies on your patients
                </h2>
                <span className="text-small text-ink-500">view only · you can comment</span>
                <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
                  {teamChips.length === 0 && (
                    <span className="text-small text-ink-500">
                      No other therapists this fortnight
                    </span>
                  )}
                  {teamChips.map((c) => (
                    <span
                      key={`${c.therapy}${c.therapist}`}
                      className="inline-flex h-8 items-center rounded-full border border-border-strong px-3 text-caption font-semibold text-ink-900"
                    >
                      {therapyShort(c.therapy)} · {c.therapist} · {c.n}
                    </span>
                  ))}
                  {teamChips.length > 0 && (
                    <button
                      type="button"
                      aria-expanded={teamOpen}
                      onClick={() => setTeamOpen((o) => !o)}
                      className="inline-flex cursor-pointer items-center gap-1 text-small font-semibold text-accent hover:underline"
                    >
                      {teamOpen ? "Hide" : "Show"}
                      {teamOpen ? (
                        <ChevronDown className="size-4" />
                      ) : (
                        <ChevronRight className="size-4" />
                      )}
                    </button>
                  )}
                </div>
              </div>
              {teamOpen && (
                <div className="overflow-x-auto border-t border-border">
                  <table className="w-full min-w-[980px] border-collapse text-left">
                    <tbody>
                      {sortItems(
                        matchItems(
                          list.team,
                          { ...f, therapies: [], statuses: [], tab: "all", date: "" },
                          now,
                        ),
                        "visit",
                      ).map((i) => (
                        <ItemRow key={i.id} item={i} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>

        <aside aria-label="Next steps" className="flex flex-col gap-4">
          <section className="rounded-card border border-border bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-section font-semibold text-ink-900">Suggestions</h2>
              <span className="flex items-center gap-2 text-small text-ink-500">
                <RuleMark>Rule</RuleMark> you decide
              </span>
            </div>
            <ul className="mt-3 divide-y divide-border">
              {suggestions.length === 0 && (
                <li className="py-3 text-small text-ink-500">Nothing to suggest right now.</li>
              )}
              {suggestions.map((s) => (
                <li key={s.title} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-small font-semibold text-ink-900">{s.title}</p>
                    <p className="text-caption text-ink-500">{s.note}</p>
                  </div>
                  {s.href ? (
                    <ButtonLink
                      href={s.href}
                      size="sm"
                      variant={s.primary ? "primary" : "secondary"}
                      className="h-9 px-4"
                    >
                      {s.label}
                    </ButtonLink>
                  ) : (
                    <Button
                      size="sm"
                      variant={s.primary ? "primary" : "secondary"}
                      className="h-9 px-4"
                      onClick={s.run}
                    >
                      {s.label}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-caption text-ink-500">
              Suggestions come from your due dates and checks. Nothing is done until you open it.
            </p>
          </section>

          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="flex items-center gap-2 text-section font-semibold text-ink-900">
              <Lock className="size-4" aria-hidden="true" /> Can&apos;t sign yet
              <span className="rounded-full bg-over-bg px-2 text-caption font-bold text-over">
                {blocked.length}
              </span>
            </h2>
            <ul className="mt-3 divide-y divide-border">
              {blocked.length === 0 && (
                <li className="py-3 text-small text-ink-500">
                  Nothing is blocked. Everything can be signed.
                </li>
              )}
              {blocked.map((i) => (
                <li key={i.id}>
                  <a href={i.blocker?.href} className="block py-3 hover:bg-sunken/50">
                    <p className="text-small font-semibold text-ink-900">
                      {i.patient.split(" ")[0]} · {workLabel[i.type].toLowerCase()}
                    </p>
                    <p className="text-caption text-ink-500">{i.blocker?.text}</p>
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="flex items-center gap-2 text-section font-semibold text-ink-900">
              <Bookmark className="size-4" aria-hidden="true" /> Saved views
            </h2>
            <ul className="mt-3">
              <li>
                <Link
                  href="/therapist/documentation?show=late"
                  className="flex min-h-9 w-full items-center justify-between gap-3 text-small text-ink-900 hover:text-accent hover:no-underline"
                >
                  <span>Late notes</span>
                  <span className="text-ink-500 tabular-nums">{lateDocs.length}</span>
                </Link>
              </li>
              {[
                ...builtinViews
                  .filter((v) => v.id !== "late-notes")
                  .map((v) => ({ id: v.id, label: v.label, x: viewFilters(v.apply) })),
                ...custom.map((v) => ({ id: v.id, label: v.label, x: v.filters })),
              ].map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setState(v.x);
                      setLimit(FIRST);
                    }}
                    className="flex min-h-9 w-full cursor-pointer items-center justify-between gap-3 text-left text-small text-ink-900 hover:text-accent"
                  >
                    {v.label}
                    <span className="font-semibold tabular-nums">{viewCount(v.x)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {naming === null ? (
              <button
                type="button"
                onClick={() => setNaming("")}
                className="mt-2 cursor-pointer text-small font-semibold text-accent hover:underline"
              >
                + Save current filters
              </button>
            ) : (
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (naming.trim()) saveView(naming.trim());
                }}
              >
                <input
                  autoFocus
                  value={naming}
                  onChange={(e) => setNaming(e.target.value)}
                  aria-label="View name"
                  placeholder="Name this view"
                  className="h-9 min-w-0 flex-1 rounded-control border border-border-strong bg-surface px-3 text-small"
                />
                <Button type="submit" size="sm" variant="primary" disabled={!naming.trim()}>
                  Save
                </Button>
              </form>
            )}
          </section>
        </aside>
      </div>

      {panel && (
        <FiltersSheet
          filters={f}
          set={set}
          counts={counts}
          therapies={therapyOptions}
          ownTherapy={own}
          results={shown.length}
          onSave={() => {
            setPanel(false);
            setNaming("");
          }}
          onClear={clear}
          onClose={() => setPanel(false)}
        />
      )}
      {adding && (
        <NewAssessment
          patients={patients.data?.rows ?? []}
          me={list.mine[0]?.therapist ?? ""}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}

function GroupBlock({
  title,
  mine,
  by,
  count,
  late,
  sample,
  children,
}: {
  title: string;
  mine: boolean;
  by: GroupBy;
  count: number;
  late: number;
  sample: WorkItem | undefined;
  children: React.ReactNode;
}) {
  const Icon: LucideIcon =
    by === "therapy" ? (title === "Occupational Therapy" ? Hand : Stethoscope) : Layers;
  return (
    <>
      <thead>
        <tr className={mine ? "bg-accent-tint/60" : "bg-sunken"}>
          <th colSpan={6} className="px-5 py-3 font-normal">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={cn(
                  "flex size-9 flex-none items-center justify-center rounded-control",
                  mine ? "bg-accent-fill text-on-accent" : "bg-surface text-ink-700",
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="text-section font-semibold text-ink-900">{title}</span>
              {by === "therapy" && (
                <span className="text-small text-ink-500">
                  {mine
                    ? "your therapy · you can edit and sign"
                    : `${sample?.therapist ?? "team"} · view only`}
                </span>
              )}
              <span className="ml-auto text-small text-ink-700">
                <b className="text-ink-900">{count}</b> {count === 1 ? "item" : "items"}
                {late > 0 && <span className="font-semibold text-over"> · {late} late</span>}
              </span>
            </div>
          </th>
        </tr>
        <tr className="border-t border-border">
          {["Work", "Patient", "Stage", "Visit", "Due", ""].map((h, i) => (
            <th
              key={h || i}
              scope="col"
              className={cn("py-2.5 label-caps text-ink-500", i === 0 ? "px-5" : "px-3")}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </>
  );
}

function PlainPick<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <label className="inline-flex items-center gap-1">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        aria-label={label}
        className="cursor-pointer rounded-control bg-transparent font-semibold text-ink-900"
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

type Suggestion = {
  title: string;
  note: string;
  label: string;
  primary: boolean;
  href?: string;
  run?: () => void;
};

/** Up to three next steps, worked out from due dates and checks, never from clinical content. */
function buildSuggestions(
  mine: WorkItem[],
  set: (n: Partial<Filters>) => void,
  lateNotes: DocRow[],
): Suggestion[] {
  const out: Suggestion[] = [];
  if (lateNotes.length)
    out.push({
      title: `Finish the ${lateNotes.length} late ${lateNotes.length === 1 ? "note" : "notes"}`,
      note: lateNotes
        .slice(0, 3)
        .map((i) => i.participant.split(" ")[0])
        .join(", "),
      label: "Show",
      primary: true,
      href: "/therapist/documentation?show=late",
    });
  const ready = mine.find(
    (i) =>
      i.statuses.includes("sign") &&
      i.type !== "session" &&
      i.action &&
      !i.statuses.includes("blocked"),
  );
  if (ready?.action)
    out.push({
      title: `${ready.patient.split(" ")[0]}'s ${workLabel[ready.type].toLowerCase()} is ready to sign`,
      note: ready.stageNote,
      label: "Open",
      primary: true,
      href: ready.action.href,
    });
  const review = mine.find((i) => i.type === "review" && i.action?.label === "Book review");
  if (review?.action)
    out.push({
      title: `Book ${review.patient.split(" ")[0]}'s review`,
      note: review.stageNote,
      label: "Review",
      primary: false,
      href: review.action.href,
    });
  return out.slice(0, 3);
}

function ClinicalSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-label="Loading Clinical">
      <Skeleton className="h-12 w-64" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-36" />
      <Skeleton className="h-96" />
    </div>
  );
}

export { EmptyNote };
