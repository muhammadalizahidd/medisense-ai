"use client";

import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  House,
  LogOut,
  Mail,
  Pause,
  Play,
  School,
  Trees,
  Video,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { programLook } from "@/components/ui/care-tags";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Field, inputClass } from "@/components/ui/sheet";
import { TabPanel, Tabs, useTab } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import type { Actor } from "@/lib/admin-flow/actions";
import { closeOffRows, firstName } from "@/lib/admin-flow/derive";
import {
  checkLook,
  checkName,
  checkOf,
  checksSummary,
  handoverList,
  regionLabel,
  requiredChecks,
  spanLabel,
  weekOn,
} from "@/lib/admin-flow/people";
import { clock, dayShort, dayYear } from "@/lib/admin-flow/time";
import {
  PLACES,
  PROGRAMS,
  type FlowState,
  type Place,
  type Program,
  type Therapist,
} from "@/lib/admin-flow/types";
import { useFlow } from "../use-flow";
import { Empty, FlowProgram, FlowScreen, Panel, td, th } from "../ui";
import { lookLabel, lookTone, Pick, Tag, useBusy, WeekPattern } from "./bits";
import { ChecksDetail } from "./checks-tab";
import { HoursDecision } from "./hours-decision";
import { HoursForm } from "./hours-form";
import { RecordLeave } from "./people-hr";
import { ProfileCard } from "./profile-card";
import { plainDate } from "./therapist-list";

/** One therapist's staff record. An old link by database id finds the same person by name. */
export function StaffRecord({ id }: { id: string }) {
  return (
    <FlowScreen>
      {(state, actor) => {
        const t = state.therapists.find((x) => x.id === id);
        return t ? (
          <Record state={state} t={t} actor={actor} />
        ) : (
          <Empty>
            This therapist isn&apos;t on the team list.{" "}
            <Link href="/care/therapists" className="font-semibold text-accent">
              Back to Therapists
            </Link>
          </Empty>
        );
      }}
    </FlowScreen>
  );
}

export function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-small">
      <ArrowLeft className="size-4 text-accent" aria-hidden="true" />
      {items.map((x, i) => (
        <span key={x.label} className="flex items-center gap-2">
          {i > 0 && <span className="text-ink-500">/</span>}
          {x.href ? (
            <Link href={x.href} className="font-semibold text-accent">
              {x.label}
            </Link>
          ) : (
            <span className="text-ink-700">{x.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

function Rows({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="divide-y divide-border text-body">
      {rows.map(([k, v], i) => (
        <div key={i} className="flex justify-between gap-4 py-2.5">
          <dt className="text-ink-700">{k}</dt>
          <dd className="text-right font-semibold text-ink-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
const EditButton = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className="cursor-pointer text-small font-semibold text-accent"
  >
    Edit
  </button>
);

const placeLook: Record<Place, { icon: LucideIcon; label: string; needs: string }> = {
  Home: { icon: House, label: "Home visit", needs: "Needs car insurance" },
  School: { icon: School, label: "School", needs: "Needs Blue Card" },
  Community: { icon: Trees, label: "Community", needs: "Needs car insurance" },
  Telehealth: { icon: Video, label: "Telehealth", needs: "No extra check" },
};

function Record({ state, t, actor }: { state: FlowState; t: Therapist; actor: Actor }) {
  const who = firstName(t.name);
  const sum = checksSummary(t);
  const pending = state.hoursRequests.find((h) => h.therapistId === t.id && h.status === "pending");
  const leave = state.leave.filter((l) => l.therapistId === t.id && l.status !== "draft");
  const leaveWaiting = leave.filter((l) => l.status === "pending");
  const checksOpen = sum.renew + sum.expired + sum.review + sum.missing;
  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "patients", label: "Patients", count: t.caseload },
    { id: "visits", label: "Visits" },
    {
      id: "checks",
      label: "Registration and checks",
      count: checksOpen,
      alert: sum.expired + sum.missing > 0,
    },
    { id: "services", label: "Services and skills" },
    {
      id: "availability",
      label: "Availability and leave",
      count: leaveWaiting.length + (pending ? 1 : 0),
    },
    { id: "activity", label: "Activity" },
  ] as const;
  const [tab, setTab] = useTab<(typeof tabs)[number]["id"]>(tabs);
  const [hoursOpen, setHoursOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-4">
      <Crumbs
        items={[{ label: "Therapists", href: "/care/therapists" }, { label: "Staff record" }]}
      />
      <ProfileCard
        state={state}
        t={t}
        mode="admin"
        actions={
          <>
            <ButtonLink href={`mailto:${t.email}`}>
              <Mail className="size-4" aria-hidden="true" />
              Email
            </ButtonLink>
            <ButtonLink href={`/care/schedule?view=week&therapist=${t.id}`}>
              <CalendarDays className="size-4" aria-hidden="true" />
              Calendar
            </ButtonLink>
            <StatusMenu t={t} />
          </>
        }
      />
      <Tabs label="Staff record" tabs={tabs} value={tab} onChange={setTab} />
      <TabPanel id="overview" value={tab}>
        <Overview
          state={state}
          t={t}
          onTab={setTab}
          onHours={() => setHoursOpen(true)}
          onEdit={() => setEditing(true)}
          pending={pending}
        />
      </TabPanel>
      <TabPanel id="patients" value={tab}>
        <PatientsTab state={state} t={t} />
      </TabPanel>
      <TabPanel id="visits" value={tab}>
        <VisitsTab state={state} t={t} />
      </TabPanel>
      <TabPanel id="checks" value={tab}>
        <ChecksDetail state={state} t={t} actor={actor} />
      </TabPanel>
      <TabPanel id="services" value={tab}>
        <CanSee t={t} onEdit={() => setEditing(true)} />
      </TabPanel>
      <TabPanel id="availability" value={tab}>
        {pending && <HoursDecision state={state} t={t} h={pending} />}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Pattern state={state} t={t} onEdit={() => setHoursOpen(true)} pending={pending} />
          <Panel
            title="Leave"
            aside={
              <Button size="sm" onClick={() => setAdding(true)}>
                Record leave
              </Button>
            }
          >
            <Rows
              rows={[
                ["Annual leave", `${t.leave.annual.left} of ${t.leave.annual.of} days left`],
                ["Personal leave", `${t.leave.personal.left} of ${t.leave.personal.of} days left`],
                ["Training used", `${t.leave.training} days`],
              ]}
            />
            <ul className="mt-2 divide-y divide-border border-t border-border">
              {leave.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="min-w-0 flex-1 text-body text-ink-900">
                    <b className="font-semibold">{spanLabel(l.fromD, l.toD, true)}</b>
                    <span className="block text-small text-ink-500">
                      {l.type} · {l.workDays} working {l.workDays === 1 ? "day" : "days"}
                    </span>
                  </span>
                  {l.status === "pending" ? (
                    <Link
                      href={`/care/hr?id=${l.id}`}
                      className="text-small font-semibold text-accent"
                    >
                      Plan and decide
                    </Link>
                  ) : (
                    <Tag tone={l.status === "declined" ? "neutral" : "healthy"}>
                      {l.status === "approved"
                        ? "Approved"
                        : l.status === "taken"
                          ? "Taken"
                          : "Declined"}
                    </Tag>
                  )}
                </li>
              ))}
              {leave.length === 0 && (
                <li className="py-4 text-small text-ink-500">No leave is recorded.</li>
              )}
            </ul>
          </Panel>
        </div>
      </TabPanel>
      <TabPanel id="activity" value={tab}>
        <Panel title="Activity">
          <ul className="divide-y divide-border">
            {t.history.map((h, i) => (
              <li key={i} className="flex justify-between gap-4 py-3 text-body">
                <span className="text-ink-900">
                  <b className="font-semibold">{h.text}</b>
                  <span className="block text-small text-ink-500">{h.sub}</span>
                </span>
                <span className="flex-none text-small text-ink-500">{dayYear(h.d)}</span>
              </li>
            ))}
            {t.history.length === 0 && (
              <li className="py-4 text-body text-ink-500">Nothing recorded yet.</li>
            )}
          </ul>
        </Panel>
      </TabPanel>
      {hoursOpen && (
        <Dialog
          title={`Change ${who}'s working hours`}
          description="Their current hours stay until the change is approved."
          size="lg"
          onRequestClose={() => setHoursOpen(false)}
        >
          <HoursForm state={state} t={t} admin onDone={() => setHoursOpen(false)} />
        </Dialog>
      )}
      {editing && <EditCanSee t={t} onClose={() => setEditing(false)} />}
      {adding && <RecordLeave state={state} therapistId={t.id} onClose={() => setAdding(false)} />}
    </div>
  );
}

function StatusMenu({ t }: { t: Therapist }) {
  const [open, setOpen] = useState(false);
  const [busy, run] = useBusy();
  const paused = t.status === "paused";
  const fixed = t.status !== "active" && !paused;
  return (
    <div
      className="relative"
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <Button aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        Change status
        <ChevronDown className="size-4" aria-hidden="true" />
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-2 w-72 rounded-card border border-border bg-surface p-1.5 shadow-overlay"
        >
          <button
            type="button"
            role="menuitem"
            disabled={fixed || busy !== null}
            onClick={async () => {
              await run("status", {
                type: "therapist.status",
                therapistId: t.id,
                status: paused ? "active" : "paused",
              });
              setOpen(false);
            }}
            className="flex w-full cursor-pointer items-start gap-2.5 rounded-control px-3 py-2.5 text-left text-small hover:bg-sunken disabled:cursor-not-allowed"
          >
            {paused ? (
              <Play className="mt-0.5 size-4 flex-none text-ink-500" aria-hidden="true" />
            ) : (
              <Pause className="mt-0.5 size-4 flex-none text-ink-500" aria-hidden="true" />
            )}
            <span>
              <b className={cn("block font-semibold", fixed ? "text-ink-500" : "text-ink-900")}>
                {paused ? "Offer new patients again" : "Pause new patients"}
              </b>
              <span className="text-ink-500">
                {fixed
                  ? "Only the clinical lead makes them active, by verifying their checks"
                  : paused
                    ? "Matching can offer referrals again"
                    : "Booked visits stay as they are"}
              </span>
            </span>
          </button>
          <Link
            href={`/care/therapists/${t.id}/leaving`}
            role="menuitem"
            className="flex items-start gap-2.5 rounded-control px-3 py-2.5 text-small hover:bg-sunken hover:no-underline"
          >
            <LogOut className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />
            <span>
              <b className="block font-semibold text-over">Leaving Medisense</b>
              <span className="text-ink-500">Hand over patients before the last day</span>
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}

type Pending = FlowState["hoursRequests"][number] | undefined;

function Pattern({
  state,
  t,
  onEdit,
  pending,
}: {
  state: FlowState;
  t: Therapist;
  onEdit: () => void;
  pending: Pending;
}) {
  const next = state.leave
    .filter(
      (l) => l.therapistId === t.id && l.toD >= 0 && ["approved", "pending"].includes(l.status),
    )
    .sort((a, b) => a.fromD - b.fromD)[0];
  return (
    <Panel
      title="Working pattern"
      aside={<EditButton label={`Edit ${t.name}'s working hours`} onClick={onEdit} />}
    >
      <WeekPattern week={weekOn(t, 0)} next={pending?.week} />
      <div className="mt-4 grid gap-x-8 md:grid-cols-2">
        <Rows
          rows={[
            ["Region", regionLabel(t.area)],
            ["Starts from", `Home · ${t.base}`],
            ["Longest drive", `${t.maxDrive} min between visits`],
          ]}
        />
        <Rows
          rows={[
            ["Most visits a day", t.maxVisits],
            ["Session length", `${t.sessionMin} min · assessments ${t.reviewMin}`],
            [
              "Next leave",
              next
                ? `${spanLabel(next.fromD, next.toD)}${next.status === "pending" ? " (waiting)" : ""}`
                : "None booked",
            ],
          ]}
        />
      </div>
    </Panel>
  );
}

function Overview({
  state,
  t,
  onTab,
  onHours,
  onEdit,
  pending,
}: {
  state: FlowState;
  t: Therapist;
  onTab: (tab: "checks" | "patients" | "availability") => void;
  onHours: () => void;
  onEdit: () => void;
  pending: Pending;
}) {
  const who = firstName(t.name);
  const close = closeOffRows(state).find((r) => r.therapist.id === t.id);
  const offers = state.referrals.filter(
    (r) => r.offer?.therapistId === t.id && r.offer.status === "waiting",
  );
  const past = state.visits.filter((v) => v.therapistId === t.id && v.d < 0 && v.d >= -90);
  const missed = past.filter((v) => v.status === "cancelled" || v.status === "dna").length;
  const leave = state.leave.filter((l) => l.therapistId === t.id && l.toD >= 0);
  const span = (status: string) =>
    leave
      .filter((l) => l.status === status)
      .map(
        (l) =>
          `${spanLabel(l.fromD, l.toD)} · ${l.workDays} working ${l.workDays === 1 ? "day" : "days"}`,
      )
      .join("; ") || "None";
  const reminded = t.checks.find((c) => c.remindedD !== undefined && checkLook(c) !== "verified");
  const open = t.onboarding?.some((x) => !x.done);
  return (
    <>
      {t.leaving?.status === "draft" && (
        <p className="rounded-card border border-watch-dot/50 bg-watch-bg/50 px-4 py-3 text-body text-ink-900">
          A leaving plan is saved but not confirmed.{" "}
          <Link href={`/care/therapists/${t.id}/leaving`} className="font-semibold text-accent">
            Open it
          </Link>
        </p>
      )}
      {pending && <HoursDecision state={state} t={t} h={pending} />}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Pattern state={state} t={t} onEdit={onHours} pending={pending} />
          <CanSee t={t} onEdit={onEdit} />
        </div>
        <div className="space-y-5">
          {open && <Onboarding t={t} />}
          <Panel
            title="Registration and checks"
            aside={
              <button
                type="button"
                onClick={() => onTab("checks")}
                className="cursor-pointer text-small font-semibold text-accent"
              >
                Open
              </button>
            }
          >
            <ul className="divide-y divide-border">
              {requiredChecks(t).map((k) => {
                const c = checkOf(t, k);
                const look = c?.renewal ? "review" : checkLook(c);
                return (
                  <li
                    key={k}
                    className="grid grid-cols-[1fr_auto] items-center gap-3 py-2.5 text-body"
                  >
                    <span className="text-ink-900">
                      {checkName(k, t.discipline)}
                      <span className="block text-small text-ink-500">
                        {c && c.expiryD !== null ? plainDate(c.expiryD) : "Not uploaded"}
                      </span>
                    </span>
                    <Tag tone={lookTone[look]}>{lookLabel[look]}</Tag>
                  </li>
                );
              })}
            </ul>
            {reminded?.remindedD !== undefined && (
              <p className="border-t border-border pt-3 text-small text-ink-500">
                Reminder sent {dayShort(reminded.remindedD)} for{" "}
                {checkName(reminded.kind, t.discipline)}.
              </p>
            )}
          </Panel>
          <Panel
            title="Caseload"
            aside={
              <button
                type="button"
                onClick={() => onTab("patients")}
                className="cursor-pointer text-small font-semibold text-accent"
              >
                Patients
              </button>
            }
          >
            {t.mix.length > 0 && (
              <ul className="mb-2 grid grid-cols-3 gap-2">
                {t.mix.map((m) => (
                  <li
                    key={m.program}
                    className={cn("rounded-control px-3 py-2", programLook[m.program].tone)}
                  >
                    <span className="block text-caption font-semibold">{m.program}</span>
                    <span className="text-h2 leading-tight font-bold">{m.n}</span>
                  </li>
                ))}
              </ul>
            )}
            <Rows
              rows={[
                [
                  "Visits to close off",
                  close ? (
                    <Link key="c" href="/care/operations/close-off" className="text-over">
                      {close.open} · {close.late} late
                    </Link>
                  ) : (
                    "None"
                  ),
                ],
                [
                  "Offers waiting",
                  offers.length
                    ? `${offers.length} · ${offers.map((r) => `${r.first} ${r.last}`).join(", ")}`
                    : "None",
                ],
                ["Missed or cancelled (90 days)", `${missed} of ${past.length} visits`],
              ]}
            />
          </Panel>
          <Panel
            title="Leave"
            aside={
              <button
                type="button"
                onClick={() => onTab("availability")}
                className="cursor-pointer text-small font-semibold text-accent"
              >
                Availability and leave
              </button>
            }
          >
            <Rows
              rows={[
                [
                  "Annual leave",
                  `${t.leave.annual.left} of ${t.leave.annual.of} days · ${t.leave.annual.left * 8} h left`,
                ],
                [
                  "Personal leave",
                  `${t.leave.personal.left} of ${t.leave.personal.of} days · ${t.leave.personal.left * 8} h left`,
                ],
                ["Approved", span("approved")],
                ["Waiting", span("pending")],
              ]}
            />
          </Panel>
        </div>
      </div>
      <p className="sr-only">{who}&apos;s record has no pay or patient rating.</p>
    </>
  );
}

function Onboarding({ t }: { t: Therapist }) {
  const [busy, run] = useBusy();
  return (
    <Panel title="Before their first visit">
      <ul className="space-y-1">
        {(t.onboarding ?? []).map((x, i) => (
          <li key={x.label}>
            <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-body text-ink-900">
              <input
                type="checkbox"
                checked={x.done}
                disabled={busy !== null}
                onChange={() =>
                  void run(
                    "onboard",
                    { type: "therapist.onboard", therapistId: t.id, index: i, done: !x.done },
                    true,
                  )
                }
                className="size-4.5 accent-(--color-accent-fill)"
              />
              {x.label}
            </label>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Chips({ items }: { items: { label: string; ok: boolean }[] }) {
  if (!items.length) return <p className="mt-1.5 text-small text-ink-500">None recorded</p>;
  return (
    <ul className="mt-1.5 mb-4 flex flex-wrap gap-2">
      {items.map((x) => (
        <li
          key={x.label}
          className={cn(
            "rounded-full border px-3 py-1 text-small font-semibold",
            x.ok ? "border-border-strong text-ink-900" : "border-border text-ink-500 line-through",
          )}
        >
          {x.label}
          {!x.ok && <span className="sr-only"> (not approved)</span>}
        </li>
      ))}
    </ul>
  );
}

function CanSee({ t, onEdit }: { t: Therapist; onEdit: () => void }) {
  const who = firstName(t.name);
  return (
    <Panel
      title={`Who ${who} can see`}
      aside={<EditButton label={`Edit who ${t.name} can see`} onClick={onEdit} />}
    >
      <h3 className="label-caps text-ink-500">Approved services</h3>
      <Chips items={t.services.map((x) => ({ label: x.name, ok: x.ok }))} />
      <h3 className="label-caps text-ink-500">Programs</h3>
      <Chips items={PROGRAMS.map((p) => ({ label: p, ok: t.programs.includes(p) }))} />
      <h3 className="label-caps text-ink-500">Skills</h3>
      <Chips items={t.strengths.map((label) => ({ label, ok: true }))} />
      <h3 className="label-caps text-ink-500">Where {who} sees patients</h3>
      <ul className="mt-2 divide-y divide-border rounded-card border border-border">
        {t.settings.map((x) => {
          const look = placeLook[x.place];
          return (
            <li
              key={x.place}
              className="grid grid-cols-[2.25rem_6.5rem_3rem_1fr] items-center gap-3 px-4 py-3 text-body max-sm:grid-cols-[2.25rem_1fr_3rem]"
            >
              <span className="inline-flex size-9 items-center justify-center rounded-control bg-accent-tint text-accent">
                <look.icon className="size-4.5" aria-hidden="true" />
              </span>
              <b className="font-semibold text-ink-900">{look.label}</b>
              <Tag tone={x.ok ? "healthy" : "neutral"}>{x.ok ? "Yes" : "No"}</Tag>
              <span className="flex flex-wrap justify-between gap-x-4 text-ink-700 max-sm:col-span-3">
                {x.rule}
                <span className="text-small font-semibold text-ink-500">{look.needs}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-small text-ink-500">
        Matching only offers {who} referrals that fit these. Crossed out = not approved. If a check
        lapses, only the settings it covers stop: for example, no home visits without car insurance,
        telehealth carries on.
      </p>
    </Panel>
  );
}

function EditCanSee({ t, onClose }: { t: Therapist; onClose: () => void }) {
  const [programs, setPrograms] = useState<Program[]>(t.programs);
  const [places, setPlaces] = useState<Place[]>(t.settings.filter((x) => x.ok).map((x) => x.place));
  const [limit, setLimit] = useState(String(t.limit));
  const [maxDrive, setMaxDrive] = useState(t.maxDrive);
  const [maxVisits, setMaxVisits] = useState(t.maxVisits);
  const [base, setBase] = useState(t.base);
  const [busy, run] = useBusy();
  const toggle = <T,>(list: T[], x: T) =>
    list.includes(x) ? list.filter((y) => y !== x) : [...list, x];
  const n = Number(limit);
  const bad = !Number.isInteger(n) || n < 1 || n > 60;
  return (
    <Dialog
      title={`Edit who ${firstName(t.name)} can see`}
      description="A new program or setting can need another check. It's asked for straight away."
      size="md"
      onRequestClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy !== null}
            disabled={bad || !programs.length || !places.length}
            onClick={async () => {
              const ok = await run("save", {
                type: "therapist.edit",
                therapistId: t.id,
                programs,
                places,
                limit: n,
                maxDrive,
                maxVisits,
                base,
              });
              if (ok) onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-caption font-semibold text-ink-700">Programs</p>
          <div className="flex flex-wrap gap-2">
            {PROGRAMS.map((p) => (
              <Pick
                key={p}
                multi
                on={programs.includes(p)}
                onClick={() => setPrograms(toggle(programs, p))}
              >
                {p}
              </Pick>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-caption font-semibold text-ink-700">Where they see patients</p>
          <div className="flex flex-wrap gap-2">
            {PLACES.map((p) => (
              <Pick
                key={p}
                multi
                on={places.includes(p)}
                onClick={() => setPlaces(toggle(places, p))}
              >
                {p}
              </Pick>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Caseload limit" error={bad ? "Enter a number from 1 to 60" : undefined}>
            <input
              inputMode="numeric"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Starts from (suburb)">
            <input value={base} onChange={(e) => setBase(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Longest drive between visits">
            <Select
              value={maxDrive}
              className="h-10"
              aria-label="Longest drive between visits"
              onChange={(e) => setMaxDrive(Number(e.target.value))}
            >
              {[...new Set([15, 20, 25, 30, 40, 45, 60, t.maxDrive])]
                .sort((a, b) => a - b)
                .map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Most visits a day">
            <Select
              value={maxVisits}
              className="h-10"
              aria-label="Most visits a day"
              onChange={(e) => setMaxVisits(Number(e.target.value))}
            >
              {[3, 4, 5, 6, 7, 8].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <p className="text-small text-ink-500">
          Services are approved by the clinical lead, not here.
        </p>
      </div>
    </Dialog>
  );
}

function PatientsTab({ state, t }: { state: FlowState; t: Therapist }) {
  const list = handoverList(state, t);
  return (
    <section className="overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full min-w-160 text-body">
        <thead>
          <tr>
            <th className={th}>Patient</th>
            <th className={th}>Program</th>
            <th className={th}>Service</th>
            <th className={th}>Next visit</th>
          </tr>
        </thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.patient} className="border-t border-border">
              <td className={cn(td, "font-semibold text-ink-900")}>
                {p.patientId ? (
                  <Link href={`/care/${p.patientId}`} className="text-ink-900 hover:text-accent">
                    {p.patient}
                  </Link>
                ) : (
                  p.patient
                )}
              </td>
              <td className={td}>{p.program && <FlowProgram program={p.program} />}</td>
              <td className={cn(td, "text-ink-700")}>{p.service}</td>
              <td className={cn(td, "text-ink-900")}>
                {p.next
                  ? `${dayShort(p.next.d)}, ${clock(p.next.start)} · ${p.next.place}`
                  : "Not booked"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-border px-5 py-3 text-small text-ink-500">
        {list.length < t.caseload
          ? `${list.length} of ${t.caseload} patients have an open record or a visit coming up.`
          : `${list.length} patients.`}
      </p>
    </section>
  );
}

function VisitsTab({ state, t }: { state: FlowState; t: Therapist }) {
  const list = state.visits
    .filter((v) => v.therapistId === t.id && v.d >= 0 && v.status !== "cancelled")
    .sort((a, b) => a.d - b.d || a.start - b.start);
  const [all, setAll] = useState(false);
  if (!list.length) return <Empty>No visits are booked from today.</Empty>;
  return (
    <section className="overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full min-w-160 text-body">
        <thead>
          <tr>
            <th className={th}>When</th>
            <th className={th}>Patient</th>
            <th className={th}>Visit</th>
            <th className={th}>Status</th>
          </tr>
        </thead>
        <tbody>
          {(all ? list : list.slice(0, 15)).map((v) => (
            <tr key={v.id} className="border-t border-border">
              <td className={cn(td, "font-semibold text-ink-900")}>
                {dayShort(v.d)}, {clock(v.start)}
              </td>
              <td className={cn(td, "text-ink-900")}>{v.patient}</td>
              <td className={cn(td, "text-ink-700")}>
                {v.type} · {v.place}
                {v.suburb && v.place !== "Telehealth" ? `, ${v.suburb}` : ""}
              </td>
              <td className={td}>
                <Tag
                  tone={v.changeRequested ? "watch" : v.status === "booked" ? "healthy" : "neutral"}
                >
                  {v.changeRequested
                    ? "Change requested"
                    : v.status === "booked"
                      ? "Booked"
                      : v.status === "offer"
                        ? "Offer waiting"
                        : v.status === "held"
                          ? "Held for family"
                          : "Done"}
                </Tag>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!all && list.length > 15 && (
        <p className="border-t border-border px-5 py-3">
          <button
            type="button"
            onClick={() => setAll(true)}
            className="cursor-pointer text-small font-semibold text-accent"
          >
            Show all {list.length}
          </button>
        </p>
      )}
    </section>
  );
}

/** The signed-in therapist's own record, for their profile. */
export function useMyRecord(on = true) {
  const { state, actor, error, reload } = useFlow(on);
  const t = state?.therapists.find((x) => x.id === actor?.therapistId) ?? null;
  return { state, t, error, reload, loaded: !!state };
}
