"use client";

import { ArrowRight, Check, CircleCheck, MessageSquare } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SortTh, useSort, type Sort } from "@/components/ui/sort";
import { Tag, type TagTone } from "@/components/ui/tag";
import {
  bucketOf,
  FUNNEL,
  funnelRows,
  kindOf,
  KINDS,
  listHref,
  needs,
  notStarted,
  openReferrals,
  patientTotal,
  periodWords,
  placesFree,
  reached,
  roomFor,
  settingOf,
  tasksIn,
  teamToday,
  todayStatus,
  visitsIn,
  visitsToCover,
  type Filters,
  type NeedItem,
  type TeamState,
} from "@/lib/admin-flow/dashboard";
import { fits, toggled } from "@/lib/filters";
import { adminsOf, therapistOf } from "@/lib/admin-flow/derive";
import { newPatients } from "@/lib/admin-flow/people";
import { clock, clockRange, dayShort, nowMin } from "@/lib/admin-flow/time";
import { SERVICE_NAME, type FlowState, type Task, type Visit } from "@/lib/admin-flow/types";
import { Chip, Empty, FlowHeader, FlowProgram, FlowScreen, td, th } from "../ui";
import { act, useFlow } from "../use-flow";
import { VisitPopup } from "../visit-popup";
import { FilterBar } from "./filter-bar";
import { ListSkeleton } from "./skeleton";
import { useFilters } from "./use-filters";
import { useOpens } from "./use-opens";

/** The records behind a chart, with the chart's filters already set and still changeable. */
export function DashboardList() {
  const { state, error } = useFlow();
  if (!state && !error) return <ListSkeleton />;
  return <FlowScreen>{(state) => <List state={state} />}</FlowScreen>;
}

type Part = { state: FlowState; f: Filters };

/** Opens a record, for people whose role opens that page. */
function OpenRecord({ href }: { href: string }) {
  const opens = useOpens();
  if (!opens(href)) return null;
  return (
    <ButtonLink size="sm" href={href}>
      Open
    </ButtonLink>
  );
}

function List({ state }: { state: FlowState }) {
  const { filters: f, set, query } = useFilters();
  const opens = useOpens();
  const sort = useSort();
  const get = (k: string) => query.get(k) ?? "";
  const show = get("show") || "visits";
  const part = { state, f };
  let page: { title: string; sub: string; body: ReactNode };
  switch (show) {
    case "tasks":
      page = tasksPage(part, get("due"));
      break;
    case "room":
      page = roomPage(part);
      break;
    case "patients":
      page = patientsPage(part);
      break;
    case "team":
      page = teamPage(part, get("state"));
      break;
    case "referrals":
      page = referralsPage(part, get("stage"), get("open"));
      break;
    case "need": {
      const n = needs(state, f, opens).find((x) => x.id === get("id"));
      page = {
        title: n?.label ?? "Needs attention",
        sub: `${n?.items.length ?? 0} to work through`,
        body: <Items items={n?.items ?? []} empty="Nothing here matches these filters." />,
      };
      break;
    }
    case "now": {
      const st = todayStatus(state, f, opens);
      page = {
        title: "What needs you now",
        sub: st.list.length ? `${st.list.length} to do before ${st.by}` : "Nothing right now",
        body: <Items items={st.list} empty="Nothing needs you right now." />,
      };
      break;
    }
    case "not-started": {
      const rows = visitsIn(state, f, { from: 0, to: 0 }).filter((v) => notStarted(state, v));
      page = {
        title: "Visits not started",
        sub: "Past the booked time and the therapist hasn't started the visit",
        body: <NotStarted state={state} rows={rows} />,
      };
      break;
    }
    case "cover": {
      const t = therapistOf(state, f.therapist[0]);
      const rows = t ? visitsToCover(state, t.id) : [];
      page = {
        title: t ? `${t.name}'s visits today` : "Visits to cover",
        sub: t
          ? `${t.name} is unwell. Open a visit to give it to someone else, move it or cancel it.`
          : "Choose a therapist to see their visits",
        body: <Visits state={state} rows={rows} empty="Every visit has been sorted." />,
      };
      break;
    }
    default:
      page = visitsPage(part, get("kind"));
  }
  return (
    <div className="space-y-4">
      <FlowHeader
        title={page.title}
        sub={page.sub}
        back={{
          href: listHref(show === "cover" ? { ...f, therapist: [] } : f, {}).replace(
            "/admin/home/list",
            "/admin/home",
          ),
          label: "Dashboard",
        }}
      />
      {show !== "cover" && <FilterBar state={state} filters={f} set={set} />}
      <SortContext.Provider value={sort}>{page.body}</SortContext.Provider>
    </div>
  );
}

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

const SortContext = createContext<Sort | null>(null);
/** The list's rows in the order its headings ask for. */
function Sorted<T>({
  rows,
  by,
  children,
}: {
  rows: readonly T[];
  by: Record<string, (row: T) => string | number | null | undefined>;
  children: (rows: T[]) => ReactNode;
}) {
  const sort = useContext(SortContext);
  return children(sort ? sort.apply(rows, by) : [...rows]);
}
const picked = (value: string) => value.split(",").filter(Boolean);

/** Chips that change one part of the address and keep the filters. */
function Tabs({
  f,
  extra,
  name,
  value,
  options,
  many: several,
}: {
  f: Filters;
  extra: Record<string, string>;
  name: string;
  value: string;
  /** Several can be on at once, for kinds of thing rather than stages of one journey. */
  many?: boolean;
  options: { id: string; label: string; n: number; tone?: "over" }[];
}) {
  return (
    <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
      {options.map((o) => (
        <Chip
          key={o.id || "all"}
          active={several && o.id ? picked(value).includes(o.id) : value === o.id}
          count={o.n}
          tone={o.tone}
          onClick={() => {
            const next = several && o.id ? toggled(picked(value), o.id).join(",") : o.id;
            window.history.replaceState(
              null,
              "",
              listHref(f, next ? { ...extra, [name]: next } : extra),
            );
          }}
        >
          {o.label}
        </Chip>
      ))}
    </div>
  );
}

function Table({
  head,
  children,
}: {
  /** A heading with an id sorts the list. */
  head: (string | { id: string; label: string })[];
  children: ReactNode;
}) {
  const sort = useContext(SortContext);
  return (
    <div className="overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full min-w-3xl text-small">
        <thead>
          <tr>
            {head.map((h) =>
              typeof h !== "string" && sort ? (
                <SortTh key={h.id} sort={sort} id={h.id} className={th}>
                  {h.label}
                </SortTh>
              ) : (
                <th key={typeof h === "string" ? h : h.id} className={th}>
                  {(typeof h === "string" ? h : h.label) || (
                    <span className="sr-only">Actions</span>
                  )}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}

/** The app sets a photo beside known names itself, so no initials are drawn here. */
function Person({ name, sub }: { name: string; sub?: string }) {
  return (
    <span>
      <span className="block font-medium whitespace-nowrap text-ink-900">{name}</span>
      {sub && <span className="block text-caption text-ink-500">{sub}</span>}
    </span>
  );
}

/* Visits. */
const ALL_ASSESSMENTS = "Assessments";

function visitsPage({ state, f }: Part, kind: string) {
  const all = visitsIn(state, f);
  const isAssessment = (v: Visit) => v.type === "Assessment";
  const kinds = picked(kind);
  const rows = all.filter(
    (v) => fits(kinds, kindOf(v)) || (kinds.includes(ALL_ASSESSMENTS) && isAssessment(v)),
  );
  return {
    title: kinds.length === 1 ? kind : "Visits",
    sub: `${many(rows.length, "visit")} ${periodWords(f)}`,
    body: (
      <>
        <Tabs
          f={f}
          extra={{ show: "visits" }}
          name="kind"
          many
          value={kind}
          options={[
            { id: "", label: "All visits", n: all.length },
            { id: ALL_ASSESSMENTS, label: "All assessments", n: all.filter(isAssessment).length },
            ...KINDS.map((k) => ({
              id: k,
              label: k,
              n: all.filter((v) => kindOf(v) === k).length,
            })),
          ]}
        />
        <Visits
          key={kind + JSON.stringify(f)}
          state={state}
          rows={rows}
          empty={`No visits ${periodWords(f)} match these filters.`}
        />
      </>
    ),
  };
}

function visitStatus(state: FlowState, v: Visit): { tone: TagTone; label: string } {
  if (v.status === "done") return { tone: "healthy", label: "Done" };
  if (v.status === "dna") return { tone: "over", label: "Did not attend" };
  if (notStarted(state, v)) return { tone: "over", label: "Not started" };
  if (v.d === 0 && v.startedMin !== undefined && v.startedMin <= nowMin())
    return { tone: "available", label: "In progress" };
  return v.confirmed
    ? { tone: "healthy", label: "Confirmed" }
    : { tone: "neutral", label: "Booked" };
}

const PAGE = 50;

function Visits({ state, rows, empty }: { state: FlowState; rows: Visit[]; empty: string }) {
  const [open, setOpen] = useState<string | null>(null);
  // The visit window moves, cancels and reassigns, which is scheduling work.
  const works = useOpens()("/care/schedule");
  const [most, setMost] = useState(PAGE);
  const visit = state.visits.find((v) => v.id === open);
  const sort = useContext(SortContext);
  const inOrder = [...rows].sort((a, b) => a.d - b.d || a.start - b.start);
  const sorted = sort
    ? sort.apply(inOrder, {
        when: (v) => v.d * 1440 + v.start,
        patient: (v) => v.patient,
        visit: (v) => (v.reassess ? "Review assessment" : v.type),
        where: settingOf,
        therapist: (v) => therapistOf(state, v.therapistId)?.name,
        status: (v) => visitStatus(state, v).label,
      })
    : inOrder;
  return (
    <>
      {rows.length === 0 ? (
        <Empty>{empty}</Empty>
      ) : (
        <Table
          head={[
            { id: "when", label: "When" },
            { id: "patient", label: "Patient" },
            { id: "visit", label: "Visit" },
            { id: "where", label: "Where" },
            { id: "therapist", label: "Therapist" },
            { id: "status", label: "Status" },
            "",
          ]}
        >
          {sorted.slice(0, most).map((v) => {
            const t = therapistOf(state, v.therapistId);
            const st = visitStatus(state, v);
            return (
              <tr key={v.id} className="hover:bg-sunken">
                <td className={td}>
                  <b className="block font-semibold whitespace-nowrap text-ink-900">
                    {clockRange(v.start, v.length)}
                  </b>
                  <span className="text-ink-500">{dayShort(v.d)}</span>
                </td>
                <td className={td}>
                  <b className="mb-1 block font-semibold text-ink-900">{v.patient}</b>
                  {v.program && <FlowProgram program={v.program} />}
                </td>
                <td className={td}>
                  <span className="block text-ink-900">
                    {v.reassess ? "Review assessment" : v.type}
                  </span>
                  {v.label && <span className="text-ink-500">{v.label}</span>}
                </td>
                <td className={td}>{settingOf(v)}</td>
                <td className={td}>
                  <Person name={t?.name ?? "Not assigned"} sub={t && SERVICE_NAME[t.discipline]} />
                </td>
                <td className={td}>
                  <Tag tone={st.tone}>{st.label}</Tag>
                </td>
                <td className={td}>
                  {works && (
                    <Button
                      size="sm"
                      aria-label={`Open ${v.patient}'s visit`}
                      onClick={() => setOpen(v.id)}
                    >
                      Open
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      )}
      {sorted.length > most && (
        <div className="flex items-center justify-between text-small text-ink-500">
          <span>
            Showing {most} of {sorted.length}
          </span>
          <Button onClick={() => setMost((n) => n + PAGE)}>Show more</Button>
        </div>
      )}
      {visit && <VisitPopup state={state} visit={visit} onClose={() => setOpen(null)} />}
    </>
  );
}

function NotStarted({ state, rows }: { state: FlowState; rows: Visit[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const works = useOpens()("/care/schedule");
  const run = async (v: Visit, action: "visit.started" | "visit.askStart") => {
    setBusy(v.id + action);
    await act({ type: action, visitId: v.id });
    setBusy(null);
  };
  if (rows.length === 0) return <Empty>Every visit due so far today has started.</Empty>;
  return (
    <ul className="space-y-3">
      {rows.map((v) => {
        const t = therapistOf(state, v.therapistId);
        const asked = state.notices.some((n) => n.about === v.id);
        return (
          <li
            key={v.id}
            className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-border bg-surface p-5"
          >
            <div className="min-w-60 flex-1">
              <p className="text-section font-bold text-ink-900">{v.patient}</p>
              <p className="text-body text-ink-700">
                Due {clock(v.start)} · {settingOf(v)} · {v.type.toLowerCase()}
              </p>
              <p className="mt-1 text-small font-semibold text-over">
                {nowMin() - v.start} minutes past the booked time
              </p>
            </div>
            <Person name={t?.name ?? "Not assigned"} sub={t?.phone} />
            <div className={works ? "flex flex-wrap gap-2" : "hidden"}>
              <Button
                disabled={asked}
                loading={busy === `${v.id}visit.askStart`}
                onClick={() => void run(v, "visit.askStart")}
              >
                <MessageSquare className="size-4" aria-hidden="true" />
                {asked ? "Message sent" : "Message therapist"}
              </Button>
              <Button
                variant="primary"
                loading={busy === `${v.id}visit.started`}
                onClick={() => void run(v, "visit.started")}
              >
                <Check className="size-4" aria-hidden="true" />
                It has started
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* Tasks. */
function tasksPage({ state, f }: Part, due: string) {
  const all = tasksIn(state, f);
  const isIn = (t: Task, id: string) =>
    id === "none" ? !t.owner : id === "due" ? t.dueD <= 0 : bucketOf(t) === id;
  const of = (id: string) => all.filter((t) => isIn(t, id));
  const wanted = picked(due);
  const rows = all
    .filter((t) => !wanted.length || wanted.some((id) => isIn(t, id)))
    .sort((a, b) => a.dueD - b.dueD);
  return {
    title: "Tasks",
    sub: `${many(rows.length, "open task")}`,
    body: (
      <>
        <Tabs
          f={f}
          extra={{ show: "tasks" }}
          name="due"
          many
          value={due}
          options={[
            { id: "", label: "All open", n: all.length },
            { id: "due", label: "Due", n: of("due").length },
            { id: "overdue", label: "Overdue", n: of("overdue").length, tone: "over" },
            { id: "today", label: "Today", n: of("today").length },
            { id: "later", label: "Later", n: of("later").length },
            { id: "none", label: "No owner", n: of("none").length },
          ]}
        />
        {rows.length === 0 ? (
          <Empty>No open tasks match these filters.</Empty>
        ) : (
          <Table
            head={[
              { id: "task", label: "Task" },
              { id: "due", label: "Due" },
              { id: "owner", label: "Owner" },
              "",
            ]}
          >
            <Sorted
              rows={rows}
              by={{ task: (t) => t.title, due: (t) => t.dueD, owner: (t) => t.owner }}
            >
              {(list) => list.map((t) => <TaskRow key={t.id} state={state} task={t} />)}
            </Sorted>
          </Table>
        )}
      </>
    ),
  };
}

function TaskRow({ state, task: t }: { state: FlowState; task: Task }) {
  const [busy, setBusy] = useState(false);
  const bucket = bucketOf(t);
  const run = async (action: { type: string } & Record<string, unknown>) => {
    setBusy(true);
    await act(action);
    setBusy(false);
  };
  return (
    <tr>
      <td className={td}>
        <b className="block font-semibold text-ink-900">{t.title}</b>
        <span className="text-ink-500">From {t.source}</span>
      </td>
      <td className={td}>
        <Tag tone={bucket === "overdue" ? "over" : bucket === "today" ? "watch" : "neutral"}>
          {bucket === "overdue"
            ? `Overdue · ${dayShort(t.dueD)}`
            : bucket === "today"
              ? "Today"
              : dayShort(t.dueD)}
        </Tag>
      </td>
      <td className={td}>
        <Select
          aria-label={`Owner of ${t.title}`}
          className="w-44"
          value={t.owner ?? ""}
          disabled={busy}
          onChange={(e) => {
            if (e.target.value && e.target.value !== t.owner)
              void run({ type: "task.assign", id: t.id, owner: e.target.value });
          }}
        >
          <option value="" disabled>
            Assign to…
          </option>
          {adminsOf(state).map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
          {t.owner && !adminsOf(state).includes(t.owner) && (
            <option value={t.owner}>{t.owner}</option>
          )}
        </Select>
      </td>
      <td className={td}>
        <Button
          size="sm"
          loading={busy}
          aria-label={`Mark done: ${t.title}`}
          onClick={() => void run({ type: "task.done", id: t.id })}
        >
          <CircleCheck className="size-4" aria-hidden="true" />
          Done
        </Button>
      </td>
    </tr>
  );
}

/* Therapists: room, patients and today. */
function roomPage({ state, f }: Part) {
  const r = roomFor(state, f);
  const rows = [...r.list].sort((a, b) => placesFree(b) - placesFree(a));
  return {
    title: "Room for new patients",
    sub: `${many(r.total, "place")} free across ${many(rows.length, "therapist")}`,
    body:
      rows.length === 0 ? (
        <Empty>No therapist matches these filters.</Empty>
      ) : (
        <Table
          head={[
            { id: "name", label: "Therapist" },
            { id: "region", label: "Region" },
            { id: "patients", label: "Patients" },
            { id: "free", label: "Places free" },
            "Takes",
            "",
          ]}
        >
          <Sorted
            rows={rows}
            by={{
              name: (t) => t.name,
              region: (t) => t.area,
              patients: (t) => t.caseload,
              free: placesFree,
            }}
          >
            {(list) =>
              list.map((t) => {
                const ok = newPatients(t);
                return (
                  <tr key={t.id}>
                    <td className={td}>
                      <Person name={t.name} sub={SERVICE_NAME[t.discipline]} />
                    </td>
                    <td className={td}>Brisbane {t.area}</td>
                    <td className={td}>
                      {t.caseload} of {t.limit}
                    </td>
                    <td className={td}>
                      {ok.ok ? (
                        <b className="text-section text-ink-900">{placesFree(t)}</b>
                      ) : (
                        <Tag tone="over">Not taking new patients</Tag>
                      )}
                    </td>
                    <td className={`${td} max-w-70 text-ink-500`}>{t.programs.join(", ")}</td>
                    <td className={td}>
                      <OpenRecord href={`/care/therapists/${t.id}`} />
                    </td>
                  </tr>
                );
              })
            }
          </Sorted>
        </Table>
      ),
  };
}

function patientsPage({ state, f }: Part) {
  const rows = teamToday(state, f)
    .list.map(({ therapist: t }) => ({
      t,
      mix: t.mix.filter((m) => m.n > 0 && fits(f.program, m.program)),
    }))
    .map((x) => ({ ...x, n: x.mix.reduce((a, m) => a + m.n, 0) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  return {
    title: "Patients in care",
    sub: `${many(patientTotal(state, f), "patient")} with ${many(rows.length, "therapist")}`,
    body:
      rows.length === 0 ? (
        <Empty>No patients in care match these filters.</Empty>
      ) : (
        <Table
          head={[
            { id: "name", label: "Therapist" },
            { id: "region", label: "Region" },
            { id: "patients", label: "Patients" },
            "By program",
            "",
          ]}
        >
          <Sorted
            rows={rows}
            by={{ name: (x) => x.t.name, region: (x) => x.t.area, patients: (x) => x.n }}
          >
            {(list) =>
              list.map(({ t, mix, n }) => (
                <tr key={t.id}>
                  <td className={td}>
                    <Person name={t.name} sub={SERVICE_NAME[t.discipline]} />
                  </td>
                  <td className={td}>Brisbane {t.area}</td>
                  <td className={td}>
                    <b className="text-section text-ink-900">{n}</b>
                  </td>
                  <td className={td}>
                    <span className="flex flex-wrap gap-x-4 gap-y-1">
                      {mix.map((m) => (
                        <span key={m.program} className="whitespace-nowrap text-ink-700">
                          {m.program} <b className="text-ink-900">{m.n}</b>
                        </span>
                      ))}
                    </span>
                  </td>
                  <td className={td}>
                    <OpenRecord href={`/care/therapists/${t.id}`} />
                  </td>
                </tr>
              ))
            }
          </Sorted>
        </Table>
      ),
  };
}

const teamLook: Record<TeamState, { label: string; tone: TagTone }> = {
  working: { label: "Working", tone: "healthy" },
  off: { label: "Day off", tone: "neutral" },
  leave: { label: "On leave", tone: "available" },
  unwell: { label: "Unwell", tone: "over" },
  blocked: { label: "Can't be booked", tone: "watch" },
};
function TeamAction({ f, id, unwell }: { f: Filters; id: string; unwell: boolean }) {
  const opens = useOpens();
  return unwell && opens("/care/schedule") ? (
    <ButtonLink size="sm" href={listHref({ ...f, therapist: [id] }, { show: "cover" })}>
      Cover visits
    </ButtonLink>
  ) : (
    <OpenRecord href={`/care/therapists/${id}`} />
  );
}
const TEAM_STATES: TeamState[] = ["working", "off", "leave", "unwell", "blocked"];

function teamPage({ state, f }: Part, only: string) {
  const team = teamToday(state, f);
  const rows = team.list.filter((x) => fits(picked(only), x.state));
  const visitsToday = (id: string) => today.filter((v) => v.therapistId === id).length;
  const today = visitsIn(state, { ...f, program: [], setting: [] }, { from: 0, to: 0 });
  return {
    title: "Team today",
    sub: `${team.working} of ${many(team.total, "therapist")} working`,
    body: (
      <>
        <Tabs
          f={f}
          extra={{ show: "team" }}
          name="state"
          many
          value={only}
          options={[
            { id: "", label: "Everyone", n: team.total },
            ...TEAM_STATES.map((x) => ({ id: x, label: teamLook[x].label, n: team[x] })),
          ]}
        />
        {rows.length === 0 ? (
          <Empty>Nobody matches this today.</Empty>
        ) : (
          <Table
            head={[
              { id: "name", label: "Therapist" },
              { id: "region", label: "Region" },
              { id: "today", label: "Today" },
              { id: "visits", label: "Visits today" },
              "",
            ]}
          >
            <Sorted
              rows={rows}
              by={{
                name: (x) => x.therapist.name,
                region: (x) => x.therapist.area,
                today: (x) => teamLook[x.state].label,
                visits: (x) => visitsToday(x.therapist.id),
              }}
            >
              {(list) =>
                list.map(({ therapist: t, state: st }) => (
                  <tr key={t.id}>
                    <td className={td}>
                      <Person name={t.name} sub={SERVICE_NAME[t.discipline]} />
                    </td>
                    <td className={td}>Brisbane {t.area}</td>
                    <td className={td}>
                      <Tag tone={teamLook[st].tone}>{teamLook[st].label}</Tag>
                    </td>
                    <td className={td}>{visitsToday(t.id)}</td>
                    <td className={td}>
                      <TeamAction f={f} id={t.id} unwell={st === "unwell"} />
                    </td>
                  </tr>
                ))
              }
            </Sorted>
          </Table>
        )}
      </>
    ),
  };
}

/* Referrals. */
function referralsPage({ state, f }: Part, stage: string, open: string) {
  const all = funnelRows(state, f);
  const step = FUNNEL.find((x) => x.stage === stage);
  const rows = open ? openReferrals(state, f, open) : step ? reached(all, step.stage) : all;
  return {
    title: "Referrals",
    sub: `${many(rows.length, "referral")} · ${open ? "waiting now" : "received in the last 30 days"}`,
    body: (
      <>
        <Tabs
          f={f}
          extra={{ show: "referrals" }}
          name="stage"
          value={open ? "open" : (step?.stage ?? "received")}
          options={FUNNEL.map((x) => ({
            id: x.stage,
            label: x.label,
            n: reached(all, x.stage).length,
          }))}
        />
        {rows.length === 0 ? (
          <Empty>No referrals match these filters.</Empty>
        ) : (
          <Table
            head={[
              { id: "patient", label: "Patient" },
              { id: "service", label: "Service" },
              { id: "region", label: "Region" },
              { id: "received", label: "Received" },
              { id: "therapist", label: "Therapist" },
              { id: "now", label: "Now" },
              "",
            ]}
          >
            <Sorted
              rows={rows}
              by={{
                patient: (r) => r.patient,
                service: (r) => SERVICE_NAME[r.discipline],
                region: (r) => r.area,
                received: (r) => r.receivedD,
                therapist: (r) => therapistOf(state, r.therapistId)?.name,
                now: (r) => r.now,
              }}
            >
              {(list) =>
                list.map((r) => (
                  <tr key={r.id}>
                    <td className={td}>
                      <b className="mb-1 block font-semibold text-ink-900">{r.patient}</b>
                      <FlowProgram program={r.program} />
                    </td>
                    <td className={td}>{SERVICE_NAME[r.discipline]}</td>
                    <td className={td}>Brisbane {r.area}</td>
                    <td className={td}>{dayShort(r.receivedD)}</td>
                    <td className={td}>
                      {therapistOf(state, r.therapistId)?.name ?? "Not matched yet"}
                    </td>
                    <td className={td}>
                      <Tag
                        tone={
                          r.stage === "visited"
                            ? "healthy"
                            : r.stage === "received"
                              ? "watch"
                              : "available"
                        }
                      >
                        {r.now}
                      </Tag>
                    </td>
                    <td className={td}>
                      {r.href ? (
                        <OpenRecord href={r.href} />
                      ) : (
                        <span className="text-ink-500">Closed</span>
                      )}
                    </td>
                  </tr>
                ))
              }
            </Sorted>
          </Table>
        )}
      </>
    ),
  };
}

/* Things to work through, each opening its own screen. */
function Items({ items, empty }: { items: NeedItem[]; empty: string }) {
  if (items.length === 0) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
      {items.map((i) => (
        <li key={i.id}>
          <Link
            href={i.href}
            className="flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-sunken hover:no-underline"
          >
            <span className="flex-1">
              <b className="block text-body font-semibold text-ink-900">{i.title}</b>
              <span className="block text-small text-ink-500">{i.sub}</span>
            </span>
            <ArrowRight className="size-4 text-accent" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
