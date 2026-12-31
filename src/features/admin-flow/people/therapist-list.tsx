"use client";

import {
  CalendarRange,
  CircleAlert,
  CircleCheck,
  Clock3,
  Download,
  Inbox,
  ShieldX,
  Stethoscope,
  TriangleAlert,
  UserPlus,
  UserRoundPlus,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { useRowLink } from "@/components/ui/row-link";
import { SearchField } from "@/components/ui/search-field";
import { fits, MultiSelect } from "@/components/ui/multi-select";
import { SortTh, useSort } from "@/components/ui/sort";
import { Tabs, useTab } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import {
  attention,
  caseloadLook,
  CHECK_SHORT,
  checksSummary,
  hrCounts,
  leaveOn,
  newPatients,
  peopleTotals,
  regionLabel,
  requiredChecks,
  checkOf,
  checkLook,
  WEEKDAY_LONG,
  weekHours,
  weekOn,
} from "@/lib/admin-flow/people";
import { dayYear, mondayOf } from "@/lib/admin-flow/time";
import {
  DISCIPLINES,
  type Area,
  type Discipline,
  type FlowState,
  type StaffStatus,
  type Therapist,
} from "@/lib/admin-flow/types";
import { Empty, FlowHeader, FlowScreen, Footnote, Initials, StageCard, td, th } from "../ui";
import { Tag, toneText, type Tone } from "./bits";

export const statusLook: Record<StaffStatus, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "healthy" },
  pending: { label: "Pending verification", tone: "watch" },
  invited: { label: "Invited", tone: "available" },
  paused: { label: "Paused", tone: "neutral" },
  inactive: { label: "Inactive", tone: "neutral" },
};
/** "14 Feb 2027", without the weekday. */
export const plainDate = (d: number) => dayYear(d).replace(/^\w+ /, "");

function checksCell(t: Therapist): { tone: Tone; label: string; sub: string } {
  const c = checksSummary(t);
  const kind = requiredChecks(t).find((k) => checkLook(checkOf(t, k)) === "expired");
  if (kind) {
    const x = checkOf(t, kind);
    return {
      tone: "over",
      label: "Expired",
      sub: `${CHECK_SHORT[kind]} · ${plainDate(x?.expiryD ?? 0)}`,
    };
  }
  if (c.review)
    return {
      tone: "available",
      label: "Awaiting review",
      sub: `${c.review} ${c.review === 1 ? "document" : "documents"} to check`,
    };
  if (c.missing)
    return {
      tone: t.status === "invited" ? "neutral" : "over",
      label: t.status === "invited" ? "Asked for" : "Missing",
      sub: `${c.missing} of ${c.required} not uploaded`,
    };
  const next = c.next
    ? `${CHECK_SHORT[c.next.kind]} · ${plainDate(c.next.expiryD ?? 0)}`
    : "No expiry dates";
  return c.renew
    ? { tone: "watch", label: "Renew soon", sub: next }
    : { tone: "healthy", label: "Current", sub: `Next: ${next}` };
}

/** Column widths that keep "Needs attention" in view beside the menu at 1440. */
const COLUMNS = ["16.5%", "14%", "13.5%", "13%", "14%", "10%", "19%"];

export function TherapistList() {
  return <FlowScreen>{(state) => <List state={state} />}</FlowScreen>;
}

function List({ state }: { state: FlowState }) {
  const totals = peopleTotals(state);
  const hr = hrCounts(state);
  const team = state.therapists.filter((t) => t.status !== "inactive");
  const monday = mondayOf(0);
  const awayThisWeek = (t: Therapist) =>
    [0, 1, 2, 3, 4].some((i) => {
      const l = leaveOn(state, t.id, monday + i);
      return l && l.status !== "pending";
    });
  const notes = new Map(team.map((t) => [t.id, attention(state, t)]));
  const tabs = [
    { id: "all", label: "All therapists", count: team.length },
    {
      id: "attention",
      label: "Needs attention",
      count: team.filter((t) => notes.get(t.id)).length,
      alert: true,
    },
    { id: "pending", label: "Pending verification", count: totals.pending + totals.invited },
    { id: "leave", label: "On leave this week", count: team.filter(awayThisWeek).length },
  ] as const;
  const [tab, setTab] = useTab<(typeof tabs)[number]["id"]>(tabs);
  const [therapy, setTherapy] = useState<Discipline[]>([]);
  const [area, setArea] = useState<Area[]>([]);
  const [status, setStatus] = useState<Therapist["status"][]>([]);
  const [service, setService] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const [can, setCan] = useState(false);
  const rowLink = useRowLink();
  const services = [
    ...new Set(team.flatMap((t) => t.services.filter((x) => x.ok).map((x) => x.name))),
  ].sort();
  const q = query.trim().toLowerCase();
  const sort = useSort();
  const urgent = team
    .filter(
      (t) =>
        (tab === "all" ||
          (tab === "attention" && notes.get(t.id)) ||
          (tab === "pending" && (t.status === "pending" || t.status === "invited")) ||
          (tab === "leave" && awayThisWeek(t))) &&
        fits(therapy, t.discipline) &&
        fits(area, t.area) &&
        fits(status, t.status) &&
        (!can || newPatients(t).ok) &&
        (!service.length || t.services.some((x) => x.ok && service.includes(x.name))) &&
        (!q ||
          `${t.name} ${t.staffId} ${t.discipline} ${t.services.map((x) => x.name).join(" ")}`
            .toLowerCase()
            .includes(q)),
    )
    .sort((a, b) => {
      const x = notes.get(a.id)?.rank ?? 50;
      const y = notes.get(b.id)?.rank ?? 50;
      return x - y || b.caseload / b.limit - a.caseload / a.limit || a.name.localeCompare(b.name);
    });
  const rows = sort.apply(urgent, {
    Therapist: (t) => t.name,
    Status: (t) => statusLook[t.status].label,
    Works: (t) => weekHours(weekOn(t, 0)),
    "Approved services": (t) => t.services.filter((x) => x.ok).length,
    "Registration and checks": (t) => checksCell(t).label,
    Caseload: (t) => t.caseload / t.limit,
    "Needs attention": (t) => notes.get(t.id)?.rank ?? 50,
  });
  const filtered =
    !!(therapy.length || area.length || status.length || service.length || q || can) ||
    tab !== "all";
  const shown = all || filtered ? rows : rows.slice(0, 10);

  const exportCsv = () => {
    const cell = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
    const lines = [
      [
        "Name",
        "Staff ID",
        "Therapy",
        "Region",
        "Status",
        "Working days",
        "Hours a week",
        "Approved services",
        "Registration and checks",
        "Caseload",
        "Limit",
        "Needs attention",
      ],
      ...rows.map((t) => {
        const c = checksCell(t);
        const week = weekOn(t, 0);
        const note = notes.get(t.id);
        return [
          t.name,
          t.staffId,
          t.discipline,
          regionLabel(t.area),
          statusLook[t.status].label,
          week.map((h) => (WEEKDAY_LONG[h.wd] ?? "").slice(0, 3)).join(" "),
          weekHours(week),
          t.services
            .filter((x) => x.ok)
            .map((x) => x.name)
            .join("; "),
          `${c.label}: ${c.sub}`,
          t.caseload,
          t.limit,
          note ? `${note.title}. ${note.sub}` : "Nothing to do",
        ];
      }),
    ];
    const url = URL.createObjectURL(
      new Blob([`\uFEFF${lines.map((l) => l.map(cell).join(",")).join("\r\n")}`], {
        type: "text/csv",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "medisense-therapists.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <FlowHeader
        title="Therapists"
        sub="Who works where and when, what they are approved to do, and anything stopping them from being booked."
        actions={
          <>
            <Button onClick={exportCsv}>
              <Download className="size-4" aria-hidden="true" />
              Export CSV
            </Button>
            <ButtonLink href="/care/schedule/resources">
              <CalendarRange className="size-4" aria-hidden="true" />
              This week&apos;s capacity
            </ButtonLink>
            <ButtonLink variant="primary" href="/care/therapists/new">
              <UserPlus className="size-4" aria-hidden="true" />
              Add therapist
            </ButtonLink>
          </>
        }
      />
      <div className="kpi-row">
        <StageCard
          icon={Stethoscope}
          label="Therapists"
          value={totals.all}
          sub={`${totals.north} Brisbane North · ${totals.south} South`}
          tone="neutral"
        />
        <StageCard
          icon={UserRoundPlus}
          label="Can take new patients"
          value={totals.can}
          sub={`about ${totals.places} places free`}
          tone="healthy"
          active={can}
          onClick={() => setCan((x) => !x)}
        />
        <StageCard
          icon={Clock3}
          label="Pending verification"
          value={totals.pending + totals.invited}
          sub="can't be booked until signed off"
          tone="watch"
          onClick={() => setTab("pending")}
        />
        <StageCard
          icon={ShieldX}
          label="Checks expired"
          value={totals.expired}
          sub="not offered new patients"
          tone="over"
          href="/care/hr?tab=checks"
        />
        <StageCard
          icon={Inbox}
          label="Requests waiting"
          value={hr.leave + hr.hours}
          sub={`${hr.leave} leave · ${hr.hours} ${hr.hours === 1 ? "change" : "changes"} of hours`}
          tone="available"
          href="/care/hr"
        />
      </div>
      <Tabs label="Therapists" tabs={tabs} value={tab} onChange={setTab} />
      <div className="flex flex-wrap items-center gap-2.5">
        <MultiSelect chip value={therapy} aria-label="Therapy" onChange={setTherapy}>
          <option value="">Any therapy</option>
          {DISCIPLINES.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </MultiSelect>
        <MultiSelect chip value={area} aria-label="Region" onChange={setArea}>
          <option value="">Both regions</option>
          <option value="North">Brisbane North</option>
          <option value="South">Brisbane South</option>
        </MultiSelect>
        <MultiSelect chip value={status} aria-label="Status" onChange={setStatus}>
          <option value="">Any status</option>
          {(["active", "pending", "invited", "paused"] as const).map((k) => (
            <option key={k} value={k}>
              {statusLook[k].label}
            </option>
          ))}
        </MultiSelect>
        <MultiSelect chip value={service} aria-label="Service" onChange={setService}>
          <option value="">Eligible for any service</option>
          {services.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </MultiSelect>
        {filtered && tab === "all" && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setTherapy([]);
              setArea([]);
              setStatus([]);
              setService([]);
              setQuery("");
              setCan(false);
            }}
          >
            Clear filters
          </Button>
        )}
        <SearchField
          label="Name, staff ID or service"
          placeholder="Name, staff ID or service"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="ml-auto h-10 w-72 max-sm:w-full"
        />
      </div>
      {rows.length === 0 ? (
        <Empty>
          {tab === "leave" &&
          !therapy.length &&
          !area.length &&
          !status.length &&
          !service.length &&
          !q
            ? "Nobody is on leave this week."
            : "No therapist matches these filters."}
        </Empty>
      ) : (
        <div className="relative overflow-x-auto rounded-card border border-border bg-surface">
          <table className="w-full min-w-270 table-fixed text-body">
            <colgroup>
              {COLUMNS.map((width, i) => (
                <col key={i} style={{ width }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {[
                  "Therapist",
                  "Status",
                  "Works",
                  "Approved services",
                  "Registration and checks",
                  "Caseload",
                  "Needs attention",
                ].map((h) => (
                  <SortTh key={h} sort={sort} id={h} className={cn(th, "px-3 whitespace-normal!")}>
                    {h}
                  </SortTh>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((t) => {
                const note = notes.get(t.id);
                const week = weekOn(t, 0);
                const ok = t.services.filter((x) => x.ok).map((x) => x.name);
                const c = checksCell(t);
                const load = caseloadLook(t);
                const can = newPatients(t);
                const Icon = !note
                  ? CircleCheck
                  : note.tone === "over"
                    ? CircleAlert
                    : TriangleAlert;
                return (
                  <tr
                    key={t.id}
                    {...rowLink(`/care/therapists/${t.id}`)}
                    className="cursor-pointer border-t border-border hover:bg-sunken"
                  >
                    <td
                      className={cn(
                        td,
                        "border-l-4 px-3",
                        note?.tone === "over"
                          ? "border-l-over-dot"
                          : note
                            ? "border-l-watch-dot"
                            : "border-l-transparent",
                      )}
                    >
                      <span data-no-photo className="flex items-center gap-3">
                        <Initials name={t.name} />
                        <span>
                          <Link
                            href={`/care/therapists/${t.id}`}
                            className="font-semibold text-ink-900"
                          >
                            {t.name}
                          </Link>
                          <span className="block text-small text-ink-500">
                            {t.staffId} · {t.discipline} · {t.area}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className={cn(td, "px-3")}>
                      <Tag tone={statusLook[t.status].tone}>{statusLook[t.status].label}</Tag>
                      {!can.ok && (
                        <span className="mt-1 block text-small text-ink-500">
                          {t.status === "pending" || t.status === "invited"
                            ? "Can't be booked"
                            : can.why === "Caseload full"
                              ? "Caseload full"
                              : "No new patients"}
                        </span>
                      )}
                    </td>
                    <td className={cn(td, "px-3")}>
                      <span className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((wd) => {
                          const on = week.some((h) => h.wd === wd);
                          return (
                            <span
                              key={wd}
                              title={`${WEEKDAY_LONG[wd]}: ${on ? "works" : "off"}`}
                              className={cn(
                                "inline-flex size-6 items-center justify-center rounded-tag text-caption font-bold",
                                on ? "bg-accent-tint text-accent" : "bg-sunken text-ink-500",
                              )}
                            >
                              {(WEEKDAY_LONG[wd] ?? "").slice(0, 1)}
                              <span className="sr-only">{on ? " works" : " off"}</span>
                            </span>
                          );
                        })}
                      </span>
                      <span className="mt-1 block text-small text-ink-500">
                        {weekHours(week)} h a week
                      </span>
                    </td>
                    <td className={cn(td, "px-3")}>
                      <span className="block font-medium text-ink-900">
                        {ok[0] ?? "None approved yet"}
                      </span>
                      <span className="block text-small text-ink-500">
                        {ok.length > 1
                          ? `+ ${ok.length > 3 ? `${ok.length - 1} assessments` : ok.slice(1).join(", ")}`
                          : ok.length
                            ? ""
                            : "Needs clinical lead sign-off"}
                      </span>
                    </td>
                    <td className={cn(td, "px-3")}>
                      <Tag tone={c.tone}>{c.label}</Tag>
                      <span className="mt-1 block text-small text-ink-500">{c.sub}</span>
                    </td>
                    <td className={cn(td, "px-3")}>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-ink-900">
                        {t.caseload} of {t.limit}
                        <Tag tone={load.tone}>{load.label}</Tag>
                      </span>
                      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-sunken">
                        <span
                          className={cn(
                            "block h-full rounded-full",
                            load.tone === "watch" ? "bg-watch-dot" : "bg-healthy-dot",
                          )}
                          style={{ width: `${Math.min(100, (t.caseload / t.limit) * 100)}%` }}
                        />
                      </span>
                    </td>
                    <td className={cn(td, "px-3")}>
                      <span
                        className={cn(
                          "flex gap-2 text-small font-semibold",
                          toneText[note?.tone ?? "healthy"],
                        )}
                      >
                        <Icon className="mt-0.5 size-4 flex-none" aria-hidden="true" />
                        <span>
                          {note?.title ?? "Nothing to do"}
                          {note && (
                            <span className="block font-normal text-ink-500">{note.sub}</span>
                          )}
                        </span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Footnote
        left={
          <>
            Showing {shown.length} of {filtered ? rows.length : team.length} ·{" "}
            {sort.chosen
              ? "sorted by the heading you chose"
              : "sorted by what needs attention, most urgent first"}
            {shown.length < rows.length && (
              <button
                type="button"
                onClick={() => setAll(true)}
                className="ml-2 cursor-pointer font-semibold text-accent"
              >
                Show all {rows.length}
              </button>
            )}
          </>
        }
        right="Click a therapist to open their staff record · Pay rates stay in Finance and HR"
      />
    </div>
  );
}
