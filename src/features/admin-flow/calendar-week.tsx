"use client";

import { SortTh, useSort } from "@/components/ui/sort";
import { cn } from "@/lib/cn";
import { therapistsIn, visitsIn, type Filters } from "@/lib/admin-flow/dashboard";
import { offLabel } from "@/lib/admin-flow/people";
import { dayShort, holidayName, mondayOf } from "@/lib/admin-flow/time";
import type { FlowState, Visit, VisitType } from "@/lib/admin-flow/types";
import { visitDot } from "./book-visit";
import { Initials } from "./ui";

const TYPES = Object.keys(visitDot) as VisitType[];
const head = "bg-sunken px-3 py-2.5 text-left label-caps font-semibold text-ink-500";

/** How many visits of each kind, as coloured dots with their numbers. */
export function KindCounts({ visits, named = false }: { visits: Visit[]; named?: boolean }) {
  return (
    <span
      className={cn("flex text-caption text-ink-700", named ? "flex-col" : "flex-wrap gap-x-2.5")}
    >
      {TYPES.map((type) => ({ type, n: visits.filter((v) => v.type === type).length }))
        .filter((x) => x.n > 0)
        .map((x) => (
          <span key={x.type} title={`${x.n} ${x.type}`} className="flex items-center gap-1.5">
            <i
              className={cn("size-2 flex-none rounded-full", visitDot[x.type])}
              aria-hidden="true"
            />
            {x.n}
            <span className={named ? "truncate" : "sr-only"}>{x.type}</span>
          </span>
        ))}
    </span>
  );
}

/** The whole team's week, a day in each column. A name opens that therapist's own timeline. */
export function TeamWeek({
  state,
  f,
  query,
  onTherapist,
  onDay,
}: {
  state: FlowState;
  f: Filters;
  query: string;
  onTherapist: (id: string) => void;
  onDay: (d: number) => void;
}) {
  const sort = useSort();
  const mon = mondayOf(f.d);
  const days = [0, 1, 2, 3, 4].map((i) => mon + i);
  const visits = visitsIn(state, f, { from: mon, to: mon + 4 });
  const q = query.trim().toLowerCase();
  const team = therapistsIn(state, f)
    .filter((t) => t.status !== "invited" && t.status !== "inactive")
    .filter((t) => t.name.toLowerCase().includes(q))
    .map((t) => ({ t, visits: visits.filter((v) => v.therapistId === t.id) }))
    .sort((a, b) => b.visits.length - a.visits.length || a.t.name.localeCompare(b.t.name));
  const rows = sort.apply(team, {
    name: (r) => r.t.name,
    total: (r) => r.visits.length,
    ...Object.fromEntries(
      days.map((d) => [
        String(d),
        (r: (typeof team)[number]) => r.visits.filter((v) => v.d === d).length,
      ]),
    ),
  });
  return (
    <div className="relative overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full min-w-240 table-fixed border-collapse text-small">
        <thead>
          <tr>
            <SortTh sort={sort} id="name" className={cn(head, "w-64 pl-4")}>
              Therapist
            </SortTh>
            {days.map((d) => (
              <SortTh
                key={d}
                sort={sort}
                id={String(d)}
                className={cn(head, d === 0 && "bg-accent-tint")}
              >
                {dayShort(d)}
              </SortTh>
            ))}
            <SortTh sort={sort} id="total" className={cn(head, "w-24")}>
              Week
            </SortTh>
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-border bg-canvas">
            <th scope="row" className="px-4 py-2.5 text-left font-semibold text-ink-900">
              {team.length} therapist{team.length === 1 ? "" : "s"}
            </th>
            {days.map((d) => {
              const n = visits.filter(
                (v) => v.d === d && team.some((r) => r.t.id === v.therapistId),
              ).length;
              return (
                <td key={d} className="px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() => onDay(d)}
                    className="min-h-8 w-full cursor-pointer rounded-control px-1.5 text-left font-semibold text-accent hover:bg-sunken"
                  >
                    {holidayName(d) ?? `${n} visit${n === 1 ? "" : "s"}`}
                  </button>
                </td>
              );
            })}
            <td className="px-3 font-bold text-ink-900">
              {team.reduce((n, r) => n + r.visits.length, 0)}
            </td>
          </tr>
          {rows.map(({ t, visits: own }) => (
            <tr key={t.id} className="border-t border-border hover:bg-sunken">
              <th scope="row" className="p-0 text-left font-normal">
                <button
                  type="button"
                  onClick={() => onTherapist(t.id)}
                  className="flex min-h-13 w-full cursor-pointer items-center gap-3 px-4 text-left"
                >
                  <Initials name={t.name} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink-900">{t.name}</span>
                    <span className="block truncate text-caption text-ink-500">
                      {t.discipline} · {t.area}
                    </span>
                  </span>
                </button>
              </th>
              {days.map((d) => {
                const list = own.filter((v) => v.d === d);
                const off = holidayName(d) ? "holiday" : offLabel(state, t, d);
                return (
                  <td
                    key={d}
                    className={cn("px-3 py-1.5 align-middle", off && !list.length && "hatch-away")}
                  >
                    {list.length > 0 ? (
                      <>
                        <b className="block text-ink-900">
                          {list.length} visit{list.length === 1 ? "" : "s"}
                        </b>
                        <KindCounts visits={list} />
                      </>
                    ) : (
                      <span className="text-caption text-ink-500 first-letter:uppercase">
                        {off ? (off === "leave" ? "On leave" : off) : "No visits"}
                      </span>
                    )}
                  </td>
                );
              })}
              <td className="px-3 font-semibold text-ink-900">{own.length}</td>
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={7} className="px-4 py-10 text-center text-ink-500">
                No therapist matches these filters.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-3 text-caption text-ink-700">
        {TYPES.map((x) => (
          <span key={x} className="flex items-center gap-1.5">
            <i className={cn("size-2 rounded-full", visitDot[x])} aria-hidden="true" />
            {x}
          </span>
        ))}
        <span className="ml-auto text-ink-500">
          Click a name for their timeline · click a day to open it
        </span>
      </div>
    </div>
  );
}
