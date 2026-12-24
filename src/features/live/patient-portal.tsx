"use client";

import { CheckinButton, PatientCareAi } from "./enhance-patient";
import { AppFamilyView } from "./app-family";
import { MyRequests, RequestButtons, useCareRequests, type OpenRequest } from "./care-requests";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tag, type TagTone } from "@/components/ui/tag";
import { Avatar } from "@/components/ui/premium";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { cardSurface } from "@/features/mobile/ui/styles";
import type { IconName } from "@/features/mobile/icons";
import {
  AppCard,
  AppChips,
  AppEmpty,
  AppFacts,
  AppLargeTitle,
  AppList,
  AppPage,
  AppProgress,
  AppRow,
  AppScreen,
  AppSection,
  AppSegmented,
  AppSheet,
  AppWebView,
  CountPill,
  Glyph,
  IconBadge,
  kindTone,
  SkeletonHero,
  SkeletonList,
  type BadgeTone,
} from "@/features/mobile/ui";
import { api, ApiError, useNow, useResource } from "@/lib/live/client";
import { money } from "@/lib/live/clinical";
import type { AppointmentDto } from "@/lib/live/types";
import {
  accessibilityOptions,
  activityStatuses,
  bookingModes,
  contactChannels,
  contactTimes,
  docCategories,
  MAX_UPLOAD,
  pronounOptions,
  uploadTypes,
  type PortalAppointment,
  type PortalDto,
  type PortalPlan,
} from "@/lib/live/portal";
import { practitioner } from "@/lib/live/catalogue";
import { brisbaneDay, shortDate, slotLabel, timeOfDay } from "@/lib/live/time";

/* ------------------------------------------------------------------ shared */

/** "16 April 1952": a date of birth needs its year, never a weekday. */
const fullDate = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
/** ISO dates typed by the patient read back in Australian order. */
const auDate = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? fullDate(v) : v);

export function usePortal(enabled = true) {
  return useResource<PortalDto>(enabled ? "/api/patient/portal" : null, (e) => e.type === "care");
}

type Portal = ReturnType<typeof usePortal>;

async function send(portal: Portal, body: Record<string, unknown>, done?: string) {
  try {
    const r = await api<{ message: string }>("/api/patient/portal", { body });
    toast(done ?? r.message);
    portal.reload();
    return true;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : "That didn't go through. Try again.", {
      tone: "error",
    });
    return false;
  }
}

const field =
  "w-full rounded-control border border-border-strong bg-surface px-3 py-3 text-app-body text-ink-900 placeholder:text-ink-500 focus-visible:outline-2 focus-visible:outline-accent";

function Label({ text, children, hint }: { text: string; children: ReactNode; hint?: string }) {
  return (
    <label className="mb-3 flex flex-col gap-1.5">
      <span className="text-caption font-semibold text-ink-700">{text}</span>
      {children}
      {hint && <span className="text-caption text-ink-500">{hint}</span>}
    </label>
  );
}

function toneFor(status: string): TagTone {
  if (
    /approved|accepted|paid|active|confirmed|completed|verified|submitted|received|acknowledged|current/i.test(
      status,
    )
  )
    return "healthy";
  if (
    /pending|need|review|requested|processing|draft|due|waiting|partial|being|under/i.test(status)
  )
    return "watch";
  if (/reject|declined|not accepted|cancel|expired|revoked|unable|overdue/i.test(status))
    return "over";
  if (/upcoming|progress|telehealth/i.test(status)) return "available";
  return "outline";
}

/** A heading inside a card or a sheet. */
function SubHeading({ children }: { children: ReactNode }) {
  return <h4 className="mt-4 mb-2 type-app-row text-ink-900">{children}</h4>;
}

/** What a section says while it has nothing to list. */
function Note({ children }: { children: ReactNode }) {
  return (
    <AppCard>
      <p className="text-app-body text-ink-700">{children}</p>
    </AppCard>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-3">
      <SkeletonHero />
      <SkeletonList rows={3} />
    </div>
  );
}

/* ------------------------------------------------------------------ home (Module 18) */

const actionTone: Record<string, BadgeTone> = {
  Referral: kindTone.referral,
  Plan: kindTone.plan,
  Visit: kindTone.visit,
  Invoice: kindTone.money,
  "Check-in": kindTone.task,
};

const actionIcon: Record<string, IconName> = {
  Referral: "referral",
  Plan: "plan",
  Visit: "confirmed",
  Invoice: "invoice",
  "Check-in": "task",
};

/** Where an action leads. Referrals and invoices open their own part of the Me tab. */
const target = (a: PortalDto["actions"][number]) =>
  a.kind === "Referral" ? "me/referrals" : a.kind === "Invoice" ? "me/payments" : a.tab;

/** Three at-a-glance tiles on the home screen. */
export function PortalTiles({ onTab }: { onTab: (tab: string) => void }) {
  const d = usePortal().data;
  if (!d) return null;
  const upcoming = d.appointments.filter((a) => a.status === "Upcoming").length;
  const unread = d.documents.filter((x) => x.unread).length;
  const due = d.invoices.reduce((s, i) => s + (i.status === "Payment processing" ? 0 : i.due), 0);
  const tiles: {
    key: string;
    label: string;
    icon: IconName;
    tint: string;
    badge?: number;
    body: ReactNode;
    open: () => void;
  }[] = [
    {
      key: "visits",
      label: `${upcoming} visits`,
      icon: "visits",
      tint: "text-accent",
      body: `${upcoming} Visits`,
      open: () => onTab("visits"),
    },
    {
      key: "files",
      label: `${unread} new files`,
      icon: "folder",
      tint: "text-accent",
      badge: unread,
      body: "New files",
      open: () => onTab("me/documents"),
    },
    {
      key: "pay",
      label: `${money(due)} to pay`,
      icon: "wallet",
      tint: "text-accent",
      body: (
        <>
          {money(due)}
          <span className="-mt-1.5 block text-small font-medium text-ink-500">To pay</span>
        </>
      ),
      open: () => onTab("me/payments"),
    },
  ];
  // The mock-up's tiles: a bare icon over its label, three across.
  return (
    <div data-app-tiles className="grid grid-cols-3 gap-3">
      {tiles.map((t) => (
        <button
          key={t.key}
          type="button"
          aria-label={t.label}
          onClick={t.open}
          className={cn(
            cardSurface,
            "relative flex h-25 cursor-pointer flex-col items-center justify-center gap-2 px-1 text-center text-app-body font-semibold text-ink-900 active:scale-[0.98]",
          )}
        >
          {t.badge ? (
            <span className="absolute top-2.5 right-3 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-surface bg-over px-1 text-caption leading-none font-bold text-on-accent">
              {t.badge}
            </span>
          ) : null}
          <Glyph icon={t.icon} size={32} className={t.tint} />
          <span>{t.body}</span>
        </button>
      ))}
    </div>
  );
}

type ForYouRow = {
  key: string;
  icon: IconName;
  tone: BadgeTone;
  title: string;
  detail: string;
  open: () => void;
};

const FOR_YOU_SHOWN = 4;

/** Everything waiting on the patient, in one list: the most urgent four, with the rest a tap away. */
export function PortalForYou({
  onTab,
  toRate,
  onRate,
}: {
  onTab: (tab: string) => void;
  toRate: AppointmentDto[];
  onRate: (visit: AppointmentDto) => void;
}) {
  const d = usePortal().data;
  const [all, setAll] = useState(false);
  if (!d) return <SkeletonList rows={3} />;
  const rows: ForYouRow[] = [
    ...d.actions.map((a) => ({
      key: a.title + a.detail,
      icon: actionIcon[a.kind] ?? "done",
      tone: actionTone[a.kind] ?? "blue",
      title: a.title,
      detail: a.detail,
      open: () => onTab(target(a)),
    })),
    ...toRate.map((v) => ({
      key: v.id,
      icon: "rate" as const,
      tone: "amber" as const,
      title: "How was your visit?",
      detail: `${v.therapistName.split(" ")[0]} · ${shortDate(v.start)}`,
      open: () => onRate(v),
    })),
  ];
  const list = (shown: ForYouRow[], after?: () => void) => (
    <AppList>
      {shown.map((r) => (
        <AppRow
          key={r.key}
          icon={r.icon}
          tone={r.tone}
          title={r.title}
          titleLines={2}
          subtitle={
            /^[A-Z]{2,4}-/.test(r.detail) ? (
              <span className="font-mono text-caption">{r.detail}</span>
            ) : (
              r.detail
            )
          }
          onClick={() => {
            after?.();
            r.open();
          }}
        />
      ))}
    </AppList>
  );
  return (
    <>
      <AppSection
        title="For You Today"
        subtitle="Needs your attention"
        action={
          rows.length ? (
            <CountPill onClick={() => setAll(true)}>
              {rows.length} {rows.length === 1 ? "item" : "items"}
            </CountPill>
          ) : (
            <Tag tone="healthy">All done</Tag>
          )
        }
      >
        {rows.length === 0 ? (
          <Note>Nothing needs you right now. We&apos;ll let you know when something does.</Note>
        ) : (
          list(rows.slice(0, FOR_YOU_SHOWN))
        )}
      </AppSection>
      {all && (
        <AppSheet size="large" title="For You Today" onClose={() => setAll(false)}>
          {list(rows, () => setAll(false))}
        </AppSheet>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ visits (Module 20) */

type VisitView = "Upcoming" | "Past" | "Requests";

export function PortalVisits() {
  const portal = usePortal();
  const now = useNow();
  const [view, setView] = useState<VisitView>("Upcoming");
  const [open, setOpen] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const d = portal.data;
  const upcoming = d?.appointments.filter((a) => a.status === "Upcoming") ?? [];
  const past =
    d?.appointments
      .filter((a) => a.status !== "Upcoming")
      .sort((a, b) => b.start.localeCompare(a.start)) ?? [];
  const visit = d?.appointments.find((a) => a.id === open) ?? null;
  const daysAway = (a: PortalAppointment) =>
    now === null
      ? 0
      : Math.round(
          (brisbaneDay(new Date(a.start)).getTime() - brisbaneDay(new Date(now)).getTime()) / DAY,
        );
  // The mock-up's groups: the nearest visit by day name, then this week, then later.
  const groups: { title: string; list: PortalAppointment[] }[] = [
    {
      title: upcoming[0] && daysAway(upcoming[0]) <= 0 ? "Today" : "Tomorrow",
      list: upcoming.filter((a) => daysAway(a) <= 1),
    },
    { title: "This Week", list: upcoming.filter((a) => daysAway(a) > 1 && daysAway(a) < 7) },
    { title: "Later", list: upcoming.filter((a) => daysAway(a) >= 7) },
  ];
  const months = past.reduce<{ title: string; list: PortalAppointment[] }[]>((acc, a) => {
    const title = monthName(a.start);
    const last = acc[acc.length - 1];
    if (last?.title === title) last.list.push(a);
    else acc.push({ title, list: [a] });
    return acc;
  }, []);
  return (
    <>
      <header className="flex items-center gap-3 px-4 pt-3">
        <div className="min-w-0 flex-1">
          <p className="text-small text-ink-500">
            {d ? `${upcoming.length} upcoming` : "Appointments"}
          </p>
          <h2 className="type-app-title text-ink-900">Visits</h2>
        </div>
      </header>
      <AppPage className="gap-4!">
        <AppSegmented
          label="Which visits"
          value={view}
          onChange={setView}
          items={[
            { id: "Upcoming", label: "Upcoming" },
            { id: "Past", label: "Past" },
            {
              id: "Requests",
              label: d?.bookingRequests.length
                ? `Requests (${d.bookingRequests.length})`
                : "Requests",
            },
          ]}
        />
        {!d ? (
          <Loading />
        ) : view === "Requests" ? (
          d.bookingRequests.length === 0 ? (
            <AppEmpty
              icon="book"
              title="No visit requests"
              action={
                <Button size="sm" onClick={() => setBooking(true)}>
                  Request a visit
                </Button>
              }
            >
              Ask for a visit and Scheduling will offer you a time.
            </AppEmpty>
          ) : (
            <div className="flex flex-col gap-2">
              <AppList>
                {d.bookingRequests.map((b) => (
                  <AppRow
                    key={b.id}
                    icon="book"
                    title={`${b.service} · ${b.mode}`}
                    titleLines={2}
                    subtitle={`${b.window} · sent ${shortDate(b.at)}`}
                    subtitleLines={2}
                    status={<Tag tone="watch">{b.status}</Tag>}
                  />
                ))}
              </AppList>
              <p className="text-small text-ink-500">
                A request isn&apos;t a booking. Scheduling confirms the time with you.
              </p>
            </div>
          )
        ) : view === "Past" ? (
          past.length === 0 ? (
            <AppEmpty icon="confirmed" title="No past visits">
              Visits you&apos;ve had or cancelled appear here.
            </AppEmpty>
          ) : (
            months.map((m) => (
              <VisitGroup
                key={m.title}
                title={m.title}
                aside={`${m.list.length} ${m.list.length === 1 ? "visit" : "visits"}`}
                list={m.list}
                onOpen={setOpen}
              />
            ))
          )
        ) : upcoming.length === 0 ? (
          <AppEmpty icon="confirmed" title="No upcoming visits">
            When a visit is booked it appears here.
          </AppEmpty>
        ) : (
          groups
            .filter((g) => g.list.length > 0)
            .map((g) => (
              <VisitGroup
                key={g.title}
                title={g.title}
                aside={
                  g.list.length === 1 && g.list[0]
                    ? shortDate(g.list[0].start)
                    : `${g.list.length} visits`
                }
                single={g.list.length === 1}
                list={g.list}
                onOpen={setOpen}
              />
            ))
        )}
      </AppPage>
      {/* The mock-up's request button, pinned to the phone's corner above the tab bar. */}
      <div data-app-fab className="pointer-events-none absolute right-5 bottom-27 z-20">
        <button
          type="button"
          aria-label="Request a visit"
          onClick={() => setBooking(true)}
          className="pointer-events-auto flex h-12.5 cursor-pointer items-center gap-2 rounded-full bg-accent-fill px-5.5 text-small font-bold text-on-accent shadow-overlay active:scale-[0.98]"
        >
          <Glyph icon="add" size={20} weight="bold" />
          Request
        </button>
      </div>
      {visit && <VisitScreen portal={portal} a={visit} onClose={() => setOpen(null)} />}
      {booking && d && <BookingSheet portal={portal} d={d} onClose={() => setBooking(false)} />}
    </>
  );
}

const DAY = 86_400_000;

const monthName = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", month: "long" }).format(
    new Date(iso),
  );

/** "Occupational Therapist" reads as "Occupational therapist" under a name. */
const roleFor = (service: string) => {
  const title = (practitioner as Record<string, string>)[service] ?? service;
  return title.charAt(0) + title.slice(1).toLowerCase();
};

const monthYear = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));

/** The visit's day among its neighbours, as the mock-up's date strip. A picture, not a control. */
function DayStrip({ iso, marks }: { iso: string; marks: string[] }) {
  const days = [-2, -1, 0, 1, 2, 3].map((k) => new Date(new Date(iso).getTime() + k * DAY));
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", ...o }).format(d);
  const key = (d: Date) => fmt(d, { year: "numeric", month: "numeric", day: "numeric" });
  const visitDays = new Set(marks.map((m) => key(new Date(m))));
  return (
    <div aria-hidden="true" className="no-scrollbar -mx-0.5 flex gap-2 overflow-x-auto px-0.5 pb-1">
      {days.map((d, k) => {
        const on = k === 2;
        const has = !on && visitDays.has(key(d));
        return (
          <span
            key={k}
            className={cn(
              "flex h-17 w-13.5 flex-none flex-col items-center justify-center gap-0.5 rounded-control shadow-lift",
              on ? "bg-accent-fill text-on-accent" : "bg-surface text-ink-900",
              !on && !has && "opacity-45",
            )}
          >
            <b className="text-app-title leading-none font-extrabold">
              {fmt(d, { day: "numeric" })}
            </b>
            <span className={cn("text-caption font-semibold", on ? "opacity-85" : "text-ink-500")}>
              {fmt(d, { weekday: "short" })}
            </span>
            {has && <i className="mt-0.5 size-1.5 rounded-full bg-app-2" />}
          </span>
        );
      })}
    </div>
  );
}

/** A clinician's photo in a rounded square, as the mock-up's visit rows show them. */
function SquarePhoto({ name, size }: { name: string; size: 56 | 80 }) {
  return (
    <span
      className={cn(
        "block flex-none overflow-hidden rounded-card",
        size === 56 ? "size-14" : "size-20",
      )}
    >
      <Avatar name={name} kind="staff" size={size} className="rounded-none ring-0" />
    </span>
  );
}

const whereFor = (a: PortalAppointment) =>
  a.mode === "Telehealth" ? "Video visit" : a.mode === "Home" ? "Home" : a.detail;

/** The one status a visit shows, with its time, as in the mock-up's rows. */
function VisitChip({ a }: { a: PortalAppointment }) {
  const time = `${timeOfDay(a.start)}–${timeOfDay(a.end)}`;
  if (a.changeRequest?.status === "Pending")
    return <Tag tone="available">{`${a.changeRequest.type} requested · ${time}`}</Tag>;
  if (a.status !== "Upcoming")
    return (
      <Tag tone={a.status === "Cancelled" ? "over" : "healthy"}>{`${a.status} · ${time}`}</Tag>
    );
  return (
    <Tag tone={a.confirmed ? "healthy" : "watch"}>
      {`${a.confirmed ? "Confirmed" : "Booked"} · ${time}`}
    </Tag>
  );
}

/** A heading with its date or count, then one card of visits. */
function VisitGroup({
  title,
  aside,
  single = false,
  list,
  onOpen,
}: {
  title: string;
  aside: string;
  single?: boolean;
  list: PortalAppointment[];
  onOpen: (id: string) => void;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="type-app-section text-ink-900">{title}</h3>
        <span
          className={cn(
            "text-small",
            single ? "font-bold text-accent" : "font-medium text-ink-500",
          )}
        >
          {aside}
        </span>
      </div>
      <AppList>
        {list.map((a) => (
          <AppRow
            key={a.id}
            leading={<SquarePhoto name={a.clinician} size={56} />}
            title={single ? a.clinician : shortDate(a.start)}
            subtitle={
              <>
                <span className="block">
                  {single ? roleFor(a.service) : a.clinician} · {whereFor(a)}
                </span>
                <span className="mt-1.5 block">
                  <VisitChip a={a} />
                </span>
              </>
            }
            subtitleLines={3}
            onClick={() => onOpen(a.id)}
          />
        ))}
      </AppList>
    </section>
  );
}

function VisitScreen({
  portal,
  a,
  onClose,
}: {
  portal: Portal;
  a: PortalAppointment;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"view" | "Change" | "Cancel">("view");
  const [reason, setReason] = useState("");
  const [ack, setAck] = useState(false);
  const [ticked, setTicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState<string | null>(null);
  const openRoom = async () => {
    setBusy(true);
    try {
      const { link } = await api<{ link: string }>(`/api/visits/${a.id}/join-link`, {
        method: "POST",
      });
      setRoom(link);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The video visit isn't open yet.", {
        tone: "error",
      });
    }
    setBusy(false);
  };
  const upcoming = a.status === "Upcoming";
  const pending = a.changeRequest?.status === "Pending";
  if (room)
    return (
      <AppWebView title={`Video visit · ${a.service}`} href={room} onClose={() => setRoom(null)} />
    );
  return (
    <>
      <AppScreen
        title="Visit Details"
        alwaysTitle
        header={<span className="block h-1" />}
        onClose={onClose}
        footer={
          upcoming ? (
            <div className="flex flex-col gap-1">
              <div className="flex justify-center gap-6">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setMode("Change")}
                  className="h-11 cursor-pointer px-3 text-app-body font-bold text-accent disabled:cursor-default disabled:opacity-45"
                >
                  Change
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setMode("Cancel")}
                  className="h-11 cursor-pointer px-3 text-app-body font-bold text-over disabled:cursor-default disabled:opacity-45"
                >
                  Cancel
                </button>
              </div>
              {a.telehealthJoinOpen ? (
                <Button
                  variant="primary"
                  className="h-13! w-full rounded-full!"
                  loading={busy}
                  onClick={openRoom}
                >
                  <Glyph icon="video" size={18} /> Join
                </Button>
              ) : !a.confirmed ? (
                <Button
                  variant="primary"
                  className="h-13! w-full rounded-full!"
                  loading={busy}
                  onClick={async () => {
                    setBusy(true);
                    await send(portal, { type: "confirm", appointmentId: a.id });
                    setBusy(false);
                  }}
                >
                  <Glyph icon="confirmed" size={18} /> I&apos;ll be there
                </Button>
              ) : null}
            </div>
          ) : undefined
        }
      >
        <div className="flex items-center gap-4">
          <SquarePhoto name={a.clinician} size={80} />
          <div className="min-w-0">
            <p className="type-app-title text-ink-900">{a.clinician}</p>
            <p className="text-body text-ink-500">{roleFor(a.service)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <span
                data-tag
                className="inline-flex h-5.5 items-center rounded-tag bg-available-bg px-2 text-caption leading-none font-semibold text-available"
              >
                {a.service}
              </span>
              {pending && a.changeRequest ? (
                <Tag tone="available">{a.changeRequest.type} requested</Tag>
              ) : (
                <Tag
                  tone={
                    a.confirmed && upcoming ? "healthy" : upcoming ? "watch" : toneFor(a.status)
                  }
                >
                  {a.confirmed && upcoming ? "Confirmed by you" : upcoming ? "Booked" : a.status}
                </Tag>
              )}
            </div>
          </div>
        </div>
        <section aria-label="Schedule" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h3 className="type-app-section text-ink-900">Schedule</h3>
            <span className="text-small font-medium text-ink-500">{monthYear(a.start)}</span>
          </div>
          <DayStrip
            iso={a.start}
            marks={
              portal.data?.appointments
                .filter((x) => x.status === "Upcoming")
                .map((x) => x.start) ?? []
            }
          />
        </section>
        <div className="flex flex-col gap-3">
          <AppFacts
            rows={[
              ["When", `${slotLabel(a.start)} AEST (Brisbane)`],
              ["Time", `${timeOfDay(a.start)} – ${timeOfDay(a.end)}`],
              ["Clinician", a.clinician],
              ["Where", `${a.mode} · ${a.detail}`],
              [
                "Reference",
                <span key="r" className="font-mono">
                  {a.ref}
                </span>,
              ],
            ]}
          />
          {pending && a.changeRequest && (
            <p className="rounded-card bg-watch-bg px-4 py-3 text-small text-ink-900">
              {a.changeRequest.type} requested {shortDate(a.changeRequest.at)}. The visit stays
              booked until Scheduling replies.
            </p>
          )}
          {upcoming && <CheckinButton appointmentId={a.id} />}
          {upcoming && a.mode === "Telehealth" && (
            <Button variant="soft" className="rounded-full!" loading={busy} onClick={openRoom}>
              <Glyph icon="video" size={18} /> Test my camera and microphone
            </Button>
          )}
        </div>
        {upcoming && (
          <section aria-label="Before your visit" className="flex flex-col gap-2.5">
            <h3 className="type-app-section text-ink-900">Before your visit</h3>
            <ul className="flex flex-col gap-2">
              {a.prep.map((p) => {
                const on = ticked.includes(p);
                return (
                  <li key={p}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setTicked(on ? ticked.filter((x) => x !== p) : [...ticked, p])}
                      className={cn(
                        cardSurface,
                        "flex min-h-13 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left text-app-body active:scale-[0.98]",
                        on ? "text-ink-500 line-through" : "text-ink-900",
                      )}
                    >
                      <Glyph
                        icon="done"
                        weight={on ? "fill" : "regular"}
                        className={on ? "text-healthy" : "text-ink-400"}
                      />
                      {p}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <section aria-label="What happened" className="flex flex-col gap-3">
          <h3 className="type-app-section text-ink-900">What happened</h3>
          <ol className="ml-1.5 flex flex-col gap-3.5 border-l-2 border-border pl-4.5">
            {a.events.map((e, i) => (
              <li key={i} className="relative">
                <i
                  aria-hidden="true"
                  className={cn(
                    "absolute top-1 -left-6.25 size-3 rounded-full border-2 border-page",
                    / requested$/.test(e.action) ? "bg-app-3" : "bg-accent-fill",
                  )}
                />
                <p className="text-app-body font-bold text-ink-900">{e.action}</p>
                <p className="text-small text-ink-500">
                  {shortDate(e.at)} · {e.actor}
                  {e.reason ? ` · ${e.reason}` : ""}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </AppScreen>
      {mode !== "view" && (
        <AppSheet
          size="large"
          title={mode === "Cancel" ? "Ask to cancel" : "Ask to change"}
          onClose={() => setMode("view")}
          footer={
            <>
              <Button className="flex-1" onClick={() => setMode("view")}>
                Back
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                loading={busy}
                disabled={reason.trim().length < 3 || (mode === "Cancel" && !ack)}
                onClick={async () => {
                  setBusy(true);
                  const ok = await send(portal, {
                    type: "change",
                    appointmentId: a.id,
                    kind: mode,
                    reason,
                    acknowledge: ack,
                  });
                  setBusy(false);
                  if (ok) setMode("view");
                }}
              >
                <Glyph icon="send" size={18} /> Send request
              </Button>
            </>
          }
        >
          <p className="mb-3 text-app-body text-ink-700">
            {mode === "Cancel"
              ? "Your visit stays booked until Scheduling confirms the cancellation."
              : "Tell us what would suit better. Scheduling offers a new time; nothing moves until you agree."}
          </p>
          <Label text={mode === "Cancel" ? "Why do you need to cancel?" : "What should change?"}>
            <textarea
              className={cn(field, "min-h-24")}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Label>
          {mode === "Cancel" && (
            <label className="flex items-start gap-3 rounded-control border border-border-strong p-3 text-app-body">
              <input
                type="checkbox"
                className="mt-1"
                checked={ack}
                onChange={(e) => setAck(e.target.checked)}
              />
              <span>
                I understand cancellations with less than 48 hours&apos; notice may be charged under
                my service agreement.
              </span>
            </label>
          )}
        </AppSheet>
      )}
    </>
  );
}

function BookingSheet({
  portal,
  d,
  onClose,
}: {
  portal: Portal;
  d: PortalDto;
  onClose: () => void;
}) {
  const services = [...new Set(d.careTeam.map((c) => c.service))];
  const [service, setService] = useState(services[0] ?? "");
  const [mode, setMode] = useState<(typeof bookingModes)[number]>(
    (bookingModes as readonly string[]).includes(d.profile.preferredLocation)
      ? (d.profile.preferredLocation as (typeof bookingModes)[number])
      : "Home",
  );
  const [window, setWindow] = useState("");
  const [purpose, setPurpose] = useState("");
  const [address, setAddress] = useState(d.profile.address);
  const [siteContact, setSiteContact] = useState("");
  const [otherLocation, setOther] = useState("");
  const [device, setDevice] = useState("");
  const [busy, setBusy] = useState(false);
  const site = ["School", "Daycare", "Day Program"].includes(mode);
  return (
    <AppScreen
      title="Request a Visit"
      alwaysTitle
      header={<span className="block h-1" />}
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          className="flex-1"
          loading={busy}
          disabled={!service || window.trim().length < 2}
          onClick={async () => {
            setBusy(true);
            const ok = await send(portal, {
              type: "booking",
              service,
              mode,
              window,
              purpose,
              address,
              siteContact,
              otherLocation,
              device,
            });
            setBusy(false);
            if (ok) onClose();
          }}
        >
          <Glyph icon="send" size={18} /> Send request
        </Button>
      }
    >
      <AppChips
        className="mb-3"
        label="Service"
        options={services.length ? services : ["Therapy"]}
        value={service}
        onChange={setService}
      />
      <AppChips
        className="mb-3"
        label="Where"
        options={bookingModes}
        value={mode}
        onChange={setMode}
      />
      <Label text="When suits you?" hint="For example: weekday mornings, after 3 pm, not Fridays">
        <input className={field} value={window} onChange={(e) => setWindow(e.target.value)} />
      </Label>
      {mode !== "Telehealth" && mode !== "Other community location" && (
        <Label text="Address">
          <input className={field} value={address} onChange={(e) => setAddress(e.target.value)} />
        </Label>
      )}
      {site && (
        <Label text="Site contact" hint="Name and phone of the teacher or coordinator">
          <input
            className={field}
            value={siteContact}
            onChange={(e) => setSiteContact(e.target.value)}
          />
        </Label>
      )}
      {mode === "Other community location" && (
        <Label text="Describe the location">
          <input
            className={field}
            value={otherLocation}
            onChange={(e) => setOther(e.target.value)}
          />
        </Label>
      )}
      {mode === "Telehealth" && (
        <Label text="Which device will you use?">
          <input
            className={field}
            value={device}
            onChange={(e) => setDevice(e.target.value)}
            placeholder="Laptop, tablet or phone"
          />
        </Label>
      )}
      <Label text="What is the visit for? (optional)">
        <textarea
          className={cn(field, "min-h-20")}
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
        />
      </Label>
      <p className="text-caption text-ink-500">
        This is a request. Scheduling checks therapist availability and confirms a time with you.
      </p>
    </AppScreen>
  );
}

/* ------------------------------------------------------------------ my care (Module 21) */

export function PortalCare({ progress }: { progress: ReactNode }) {
  const portal = usePortal();
  const [view, setView] = useState<"plan" | "checkin" | "progress">("plan");
  const d = portal.data;
  return (
    <>
      <AppLargeTitle title="My Care" />
      <AppPage className="gap-4!">
        <AppSegmented
          label="My care"
          value={view}
          onChange={setView}
          items={[
            {
              id: "plan",
              label: withCount("My plan", d?.plans.filter((p) => !p.acknowledged).length),
            },
            {
              id: "checkin",
              label: withCount(
                "Check-in",
                d?.questionnaires.filter((q) => q.status !== "Submitted").length,
              ),
            },
            { id: "progress", label: "Progress" },
          ]}
        />
        {view === "progress" ? (
          <div className="flex flex-col gap-3">
            <PatientCareAi />
            {progress}
          </div>
        ) : !d ? (
          <Loading />
        ) : view === "plan" ? (
          d.plans.length === 0 ? (
            <AppEmpty icon="goal" title="No plan shared yet">
              Your therapist shares your plan here once it&apos;s agreed with you.
            </AppEmpty>
          ) : (
            d.plans.map((p) => <PlanCard key={p.id} portal={portal} p={p} />)
          )
        ) : (
          d.questionnaires.map((q) => <CheckIn key={q.id} portal={portal} q={q} />)
        )}
      </AppPage>
    </>
  );
}

const withCount = (label: string, n?: number) => (n ? `${label} (${n})` : label);

function Spark({ points, target }: { points: { value: number }[]; target: string }) {
  if (points.length < 2) return null;
  const vals = points.map((p) => p.value);
  const t = Number(target);
  const all = Number.isNaN(t) ? vals : [...vals, t];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const y = (v: number) => 34 - ((v - lo) / (hi - lo || 1)) * 30;
  const step = 240 / (vals.length - 1);
  return (
    <svg
      viewBox="0 0 240 38"
      className="mt-2 h-10 w-full"
      role="img"
      aria-label={`Trend: ${vals.join(", ")}`}
    >
      {!Number.isNaN(t) && (
        <line
          x1="0"
          x2="240"
          y1={y(t)}
          y2={y(t)}
          className="stroke-healthy"
          strokeDasharray="4 4"
          strokeWidth="1"
        />
      )}
      <polyline
        fill="none"
        className="stroke-accent"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={vals.map((v, i) => `${i * step},${y(v)}`).join(" ")}
      />
      {vals.map((v, i) => (
        <circle key={i} cx={i * step} cy={y(v)} r="2.5" className="fill-accent" />
      ))}
    </svg>
  );
}

function PlanCard({ portal, p }: { portal: Portal; p: PortalPlan }) {
  const [logging, setLogging] = useState<PortalPlan["activities"][number] | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <div className="flex flex-col gap-3">
        <AppList>
          <AppRow
            leading={<Avatar name={p.clinician} kind="staff" size={52} />}
            title={p.service}
            titleLines={2}
            subtitle={`With ${p.clinician} · version ${p.version}`}
            subtitleLines={2}
            status={
              p.acknowledged ? (
                <Tag tone="healthy">Acknowledged</Tag>
              ) : (
                <Tag tone="watch">Please read</Tag>
              )
            }
          />
        </AppList>
        <p className="flex flex-wrap gap-2">
          {p.reviewDate && (
            <span
              data-tag
              className="inline-flex h-5.5 items-center gap-1.5 rounded-tag bg-available-bg px-2 text-caption leading-none font-semibold text-available"
            >
              <Glyph icon="visits" size={14} />
              Review {shortDate(`${p.reviewDate.slice(0, 10)}T00:00:00Z`)}
            </span>
          )}
          <Tag tone={toneFor(p.state)}>{p.state}</Tag>
        </p>
        {p.precautions && (
          <p className="flex gap-3 rounded-card border border-over bg-over-bg p-3.5 text-small text-ink-900">
            <Glyph icon="alert" size={20} weight="fill" className="text-over" />
            <span>
              <strong>Precaution:</strong> {p.precautions}
            </span>
          </p>
        )}
      </div>
      <section aria-label="Your goals" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="type-app-section text-ink-900">Your goals</h3>
          <span className="text-small font-medium text-ink-500">{p.goals.length}</span>
        </div>
        {p.goals.map((g) => (
          <div key={g.id} className={cn(cardSurface, "p-4")}>
            <p className="flex gap-2.5 text-app-row font-extrabold text-ink-900">
              <Glyph icon="goal" size={20} className="text-accent" />
              {g.title}
            </p>
            {g.description && <p className="mt-1 text-small text-ink-700">{g.description}</p>}
            <div className="mt-3 grid grid-cols-3 items-stretch gap-2 text-center">
              {(
                [
                  ["Started", g.baseline, false],
                  ["Now", g.current || g.baseline, true],
                  ["Aim", g.target, false],
                ] as const
              ).map(([k, v, now]) => (
                <div
                  key={k}
                  className={cn("rounded-control px-1 py-2", now ? "bg-accent-tint" : "bg-sunken")}
                >
                  <p className={cn("text-small", now ? "text-accent" : "text-ink-500")}>{k}</p>
                  <p className="text-small leading-tight font-bold text-balance text-ink-900">
                    {v ? `${v}${g.unit ? ` ${g.unit}` : ""}` : "Not recorded"}
                  </p>
                </div>
              ))}
            </div>
            <Spark points={g.points} target={g.target} />
          </div>
        ))}
      </section>
      {p.activities.length > 0 && (
        <section aria-label="Home activities" className="flex flex-col gap-3">
          <h3 className="type-app-section text-ink-900">Home activities</h3>
          {p.activities.map((a) => (
            <div key={a.id} className={cn(cardSurface, "p-4")}>
              <div className="flex items-center gap-3.5">
                <IconBadge icon="careTeam" tone="accent" size={44} />
                <div className="min-w-0 flex-1">
                  <p className="text-app-body font-bold text-ink-900">{a.name}</p>
                  <p className="text-small text-ink-500">
                    {a.frequency} · {a.dose}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="soft"
                  className="rounded-full!"
                  onClick={() => setLogging(a)}
                >
                  Log
                </Button>
              </div>
              {a.instructions && <p className="mt-2.5 text-small text-ink-700">{a.instructions}</p>}
              {a.logs[0] && (
                <div className="mt-2.5 flex flex-col gap-1.5">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Tag tone="outline">Self-reported</Tag>
                    <Tag tone={toneFor(a.logs[0].status)}>
                      {a.logs[0].status} · {shortDate(a.logs[0].at)}
                    </Tag>
                  </span>
                  <span className="text-small text-ink-500">{a.logs[0].review}</span>
                </div>
              )}
            </div>
          ))}
        </section>
      )}
      {p.acknowledged && (
        <p className="flex items-center gap-1.5 text-small text-ink-500">
          <Glyph icon="lock" size={16} />
          You acknowledged version {p.version} on {shortDate(p.acknowledged)}.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <Button className="h-13! rounded-full!" onClick={() => setAsking(true)}>
          <Glyph icon="question" size={18} /> Ask a question
        </Button>
        {p.acknowledged ? (
          <Button variant="soft" className="h-13! rounded-full!" disabled>
            <Glyph icon="check" size={18} /> Read
          </Button>
        ) : (
          <Button
            variant="primary"
            className="h-13! rounded-full!"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await send(portal, { type: "acknowledge", planId: p.id, version: p.version });
              setBusy(false);
            }}
          >
            <Glyph icon="check" size={18} /> I&apos;ve read my plan
          </Button>
        )}
      </div>
      {logging && (
        <ActivitySheet portal={portal} planId={p.id} a={logging} onClose={() => setLogging(null)} />
      )}
      {asking && <ClarifySheet portal={portal} p={p} onClose={() => setAsking(false)} />}
    </>
  );
}

function ActivitySheet({
  portal,
  planId,
  a,
  onClose,
}: {
  portal: Portal;
  planId: string;
  a: PortalPlan["activities"][number];
  onClose: () => void;
}) {
  const [status, setStatus] = useState<(typeof activityStatuses)[number] | "">("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <AppSheet
      title={`Log: ${a.name}`}
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          className="flex-1"
          loading={busy}
          disabled={!status || (status === "Unable" && reason.trim().length < 3)}
          onClick={async () => {
            setBusy(true);
            const ok = await send(portal, {
              type: "activity",
              planId,
              activityId: a.id,
              status,
              reason,
            });
            setBusy(false);
            if (ok) onClose();
          }}
        >
          Save log
        </Button>
      }
    >
      <AppChips
        className="mb-3"
        label="How did it go today?"
        options={activityStatuses}
        value={status}
        onChange={setStatus}
      />
      <Label
        text={status === "Unable" ? "What stopped you? (required)" : "Anything to add? (optional)"}
      >
        <textarea
          className={cn(field, "min-h-20")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Label>
      <p className="text-caption text-ink-500">
        Your therapist reviews your logs. If you feel unwell or are hurt, stop and call us.
      </p>
      {a.logs.length > 0 && (
        <>
          <SubHeading>Recent logs</SubHeading>
          <ul className="divide-y divide-border">
            {a.logs.slice(0, 5).map((l, i) => (
              <li key={i} className="flex items-center justify-between gap-2 py-2 text-caption">
                <span className="text-ink-700">{shortDate(l.at)}</span>
                <Tag tone={toneFor(l.status)}>{l.status}</Tag>
              </li>
            ))}
          </ul>
        </>
      )}
    </AppSheet>
  );
}

function ClarifySheet({
  portal,
  p,
  onClose,
}: {
  portal: Portal;
  p: PortalPlan;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <AppSheet
      title="Ask About Your Plan"
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          className="flex-1"
          loading={busy}
          disabled={text.trim().length < 5}
          onClick={async () => {
            setBusy(true);
            const ok = await send(portal, { type: "clarify", planId: p.id, text });
            setBusy(false);
            if (ok) onClose();
          }}
        >
          <Glyph icon="send" size={18} /> Send to {p.clinician.split(" ")[0]}
        </Button>
      }
    >
      <Label
        text="Your question"
        hint="Your plan doesn't change until your therapist replies and updates it."
      >
        <textarea
          className={cn(field, "min-h-28")}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </Label>
    </AppSheet>
  );
}

function CheckIn({ portal, q }: { portal: Portal; q: PortalDto["questionnaires"][number] }) {
  const [answers, setAnswers] = useState(q.items.map((i) => ({ answer: i.answer, na: i.na })));
  const [busy, setBusy] = useState<"draft" | "submit" | null>(null);
  const [step, setStep] = useState(0);
  const done = q.status === "Submitted";
  const left = q.items.filter(
    (it, i) => it.required && !answers[i]?.na && !answers[i]?.answer.trim(),
  ).length;
  const save = async (submit: boolean) => {
    setBusy(submit ? "submit" : "draft");
    await send(portal, { type: "questionnaire", id: q.id, answers, submit });
    setBusy(null);
  };
  const service = q.title.split(" · ")[1] ?? q.title;
  if (done)
    return (
      <AppCard title={q.title} action={<Tag tone={toneFor(q.status)}>{q.status}</Tag>}>
        <p className="-mt-1 mb-3 text-small text-ink-500">
          Self-reported · your therapist reviews it{q.at ? ` · last saved ${shortDate(q.at)}` : ""}
        </p>
        <ol className="flex flex-col divide-y divide-border">
          {q.items.map((it, i) => (
            <li key={it.q} className="py-2.5 first:pt-0 last:pb-0">
              <p className="text-small text-ink-500">
                {i + 1}. {it.q}
              </p>
              <p className="mt-0.5 text-app-body font-semibold text-ink-900">
                {answers[i]?.na ? "Not applicable" : answers[i]?.answer}
              </p>
            </li>
          ))}
        </ol>
      </AppCard>
    );
  const i = Math.min(step, q.items.length - 1);
  const it = q.items[i];
  if (!it) return null;
  const last = i === q.items.length - 1;
  return (
    <section aria-label={q.title} className="flex flex-col">
      <p className="text-small font-bold text-ink-500">
        Question {i + 1} of {q.items.length} · {service}
        {q.status === "Draft" ? " · draft saved" : ""}
      </p>
      <div className="mt-2">
        <AppProgress
          value={((i + 1) / q.items.length) * 100}
          label={`Question ${i + 1} of ${q.items.length}`}
          showLabel={false}
        />
      </div>
      <label htmlFor={`${q.id}-${i}`} className="mt-7 type-app-title text-ink-900">
        {it.q}
        {it.required && <span className="text-over"> *</span>}
      </label>
      <textarea
        id={`${q.id}-${i}`}
        disabled={answers[i]?.na}
        className={cn(field, "mt-5 min-h-30 disabled:bg-sunken")}
        value={answers[i]?.answer ?? ""}
        onChange={(e) =>
          setAnswers(answers.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))
        }
      />
      <label className="mt-4 flex items-center gap-2.5 text-app-body text-ink-700">
        <input
          type="checkbox"
          className="size-5.5 accent-(--color-accent-fill)"
          checked={answers[i]?.na ?? false}
          onChange={(e) =>
            setAnswers(answers.map((x, j) => (j === i ? { ...x, na: e.target.checked } : x)))
          }
        />
        Not applicable
      </label>
      <p className="mt-6 rounded-card bg-sunken p-4 text-small text-ink-700">
        {left ? `${left} required question${left === 1 ? "" : "s"} left.` : "Ready to send."}{" "}
        Concerns about safety go straight to your therapist.
      </p>
      <div className="mt-4 grid grid-cols-[1fr_1.4fr] gap-2.5">
        {i === 0 ? (
          <Button
            className="h-13! rounded-full!"
            loading={busy === "draft"}
            onClick={() => save(false)}
          >
            Save draft
          </Button>
        ) : (
          <Button className="h-13! rounded-full!" onClick={() => setStep(i - 1)}>
            Back
          </Button>
        )}
        {last ? (
          <Button
            variant="primary"
            className="h-13! rounded-full!"
            loading={busy === "submit"}
            disabled={left > 0}
            onClick={() => save(true)}
          >
            Submit
          </Button>
        ) : (
          <Button variant="primary" className="h-13! rounded-full!" onClick={() => setStep(i + 1)}>
            Next
          </Button>
        )}
      </div>
      {i > 0 && (
        <button
          type="button"
          disabled={busy === "draft"}
          onClick={() => save(false)}
          className="mx-auto mt-2 h-11 cursor-pointer px-3 text-small font-bold text-accent"
        >
          {busy === "draft" ? "Saving…" : "Save draft"}
        </button>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ me (Modules 18, 19, 22) */

export type MeView =
  "profile" | "family" | "funding" | "documents" | "payments" | "requests" | "referrals";

const meScreens: { id: MeView; title: string; icon: IconName; tone: BadgeTone }[] = [
  { id: "profile", title: "Profile", icon: "me", tone: "ink" },
  { id: "family", title: "My Family", icon: "family", tone: "violet" },
  { id: "funding", title: "Funding and Team", icon: "wallet", tone: kindTone.money },
  { id: "documents", title: "Documents", icon: "document", tone: kindTone.document },
  { id: "payments", title: "Payments", icon: "money", tone: kindTone.money },
  { id: "requests", title: "Ask for Care", icon: "careTeam", tone: "accent" },
  { id: "referrals", title: "Referrals", icon: "referral", tone: kindTone.referral },
];

/** What is waiting in each part of Me, shown on its menu row. */
function waitingIn(d: PortalDto, view: MeView) {
  if (view === "profile") return d.requests.filter((r) => r.status === "Pending").length;
  if (view === "documents") return d.documents.filter((x) => x.unread).length;
  if (view === "payments")
    return d.invoices.filter((i) => i.due > 0 && i.status !== "Payment processing").length;
  if (view === "referrals") return d.referrals.filter((r) => r.actionNeeded).length;
  return 0;
}

/** The mock-up's labelled badge on a Me row: "1 pending", "2 new", or the count. */
function MeBadge({ view, count }: { view: MeView; count: number }) {
  const label =
    view === "profile" ? `${count} pending` : view === "documents" ? `${count} new` : `${count}`;
  if (view === "referrals" || view === "payments") return <Tag tone="watch">{label}</Tag>;
  return (
    <span
      data-tag
      className="inline-flex h-5.5 items-center rounded-tag bg-available-bg px-2 text-caption leading-none font-semibold text-available"
    >
      {label}
      <span className="sr-only"> waiting</span>
    </span>
  );
}

export function PortalMe({
  footer,
  initialView,
  onRequest,
}: {
  footer: ReactNode;
  /** Opens the request form, for themselves or a family member. */
  onRequest: (ask: OpenRequest) => void;
  /** Opens that part straight away, for a shortcut from the home screen. */
  initialView?: MeView;
}) {
  const portal = usePortal();
  const [view, setView] = useState<MeView | null>(initialView ?? null);
  const d = portal.data;
  const screen = meScreens.find((s) => s.id === view);
  const due =
    d?.invoices.reduce((s, i) => s + (i.status === "Payment processing" ? 0 : i.due), 0) ?? 0;
  return (
    <>
      <div className="px-4 pt-3 pb-5">
        <div className={cn(cardSurface, "flex items-center gap-4 p-4")}>
          <Avatar
            name={d?.profile.legalName ?? "You"}
            size={76}
            kind="patient"
            className="ring-4 ring-accent-tint"
          />
          <div className="min-w-0">
            <h2 className="type-app-title text-ink-900">
              {d ? d.profile.preferredName || d.profile.legalName.split(" ")[0] || "You" : "You"}
            </h2>
            {d && (
              <p className="mt-1.5 flex flex-wrap items-center gap-2">
                <span
                  data-tag
                  className="inline-flex h-5.5 items-center rounded-tag border border-border-strong px-2 font-mono text-caption leading-none text-ink-700"
                >
                  {d.profile.mrn}
                </span>
                <Tag tone={toneFor(d.profile.status)}>{d.profile.status}</Tag>
              </p>
            )}
          </div>
        </div>
      </div>
      <AppPage className="gap-4! pt-0">
        <AppList label="My record">
          {meScreens.map((s) => {
            const waiting = d ? waitingIn(d, s.id) : 0;
            return (
              <AppRow
                key={s.id}
                icon={s.icon}
                tone={s.tone}
                title={s.title}
                meta={
                  s.id === "payments" && due > 0 ? (
                    <span className="font-bold text-ink-900">{money(due)}</span>
                  ) : waiting ? (
                    <MeBadge view={s.id} count={waiting} />
                  ) : undefined
                }
                onClick={() => setView(s.id)}
              />
            );
          })}
        </AppList>
        {footer}
      </AppPage>
      {screen && (
        <AppScreen title={screen.title} onClose={() => setView(null)}>
          {!d ? (
            <Loading />
          ) : view === "profile" ? (
            <ProfileView portal={portal} d={d} />
          ) : view === "family" ? (
            <AppFamilyView onRequest={onRequest} />
          ) : view === "requests" ? (
            <RequestsView onRequest={onRequest} />
          ) : view === "funding" ? (
            <FundingView portal={portal} d={d} />
          ) : view === "documents" ? (
            <DocumentsView portal={portal} d={d} />
          ) : view === "payments" ? (
            <PaymentsView portal={portal} d={d} />
          ) : (
            <ReferralsView portal={portal} d={d} />
          )}
        </AppScreen>
      )}
    </>
  );
}

/** Ask for another service or add a family member, and see where each request is up to. */
function RequestsView({ onRequest }: { onRequest: (ask: OpenRequest) => void }) {
  const requests = useCareRequests();
  return (
    <div className="flex flex-col gap-6">
      <RequestButtons data={requests.data} onOpen={onRequest} />
      <AppSection title="My Requests">
        <MyRequests requests={requests} onOpen={onRequest} />
      </AppSection>
    </div>
  );
}

function ProfileView({ portal, d }: { portal: Portal; d: PortalDto }) {
  const [sheet, setSheet] = useState<
    null | "details" | "identity" | "contact" | "medical" | "prefs"
  >(null);
  const p = d.profile;
  return (
    <>
      <AppSection
        title="My Details"
        action={
          <Button size="sm" variant="ghost" onClick={() => setSheet("details")}>
            <Glyph icon="edit" size={16} /> Edit
          </Button>
        }
      >
        <AppFacts
          rows={[
            ["Legal name", p.legalName],
            ["Preferred name", p.preferredName],
            ["Pronouns", p.pronouns],
            ["Date of birth", p.dob ? fullDate(p.dob) : ""],
            ["Home address", p.address],
            ["Postal address", p.postalSameAsHome ? "Same as home" : p.postal],
            ["Preferred visit location", p.preferredLocation],
          ]}
        />
        <Button size="sm" variant="ghost" className="w-full" onClick={() => setSheet("identity")}>
          <Glyph icon="idCard" size={18} /> Correct my legal name or date of birth
        </Button>
      </AppSection>
      <AppSection
        title="Contact"
        action={
          <Button size="sm" variant="ghost" onClick={() => setSheet("contact")}>
            <Glyph icon="edit" size={16} /> Change
          </Button>
        }
      >
        <AppFacts
          rows={[
            [
              "Email",
              <span key="e" className="flex items-center justify-end gap-1.5 break-all">
                {p.email}
                {p.emailVerified && (
                  <span className="flex" role="img" aria-label="Verified">
                    <Glyph icon="shield" size={16} className="text-healthy" />
                  </span>
                )}
              </span>,
            ],
            [
              "Mobile",
              <span key="m" className="flex items-center justify-end gap-1.5">
                {p.phone || "Not recorded"}
                {p.phoneVerified && p.phone && (
                  <span className="flex" role="img" aria-label="Verified">
                    <Glyph icon="shield" size={16} className="text-healthy" />
                  </span>
                )}
              </span>,
            ],
            [
              "Emergency contact",
              p.emergency
                ? `${p.emergency.name} (${p.emergency.relationship}) · ${p.emergency.phone}`
                : "",
            ],
          ]}
        />
      </AppSection>
      <AppSection
        title="How We Contact You"
        action={
          <Button size="sm" variant="ghost" onClick={() => setSheet("prefs")}>
            <Glyph icon="edit" size={16} /> Edit
          </Button>
        }
      >
        <AppFacts
          rows={[
            ["Preferred channel", d.prefs.channel],
            ["Best time", d.prefs.time],
            ["Language", d.prefs.language],
            ["Interpreter", d.prefs.interpreter],
            ["Accessibility", d.prefs.accessibility.join(", ") || "None"],
            ["Visit reminders", d.prefs.reminders ? "On" : "Off"],
          ]}
        />
      </AppSection>
      <AppCard
        title="My requests"
        action={
          <Button size="sm" variant="ghost" onClick={() => setSheet("medical")}>
            Health record correction
          </Button>
        }
      >
        {d.requests.length === 0 ? (
          <p className="text-small text-ink-700">
            Changes to your legal name, date of birth or health record are reviewed by our team.
            They appear here.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {d.requests.map((r) => (
              <li key={r.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-small font-semibold text-ink-900">{r.field}</p>
                  <Tag tone={toneFor(r.status)}>{r.status}</Tag>
                </div>
                <p className="mt-0.5 text-caption text-ink-700">{auDate(r.to)}</p>
                {r.kind === "Medical record" && (
                  <p className="text-caption text-ink-500 italic">
                    Reported by you · not verified until your clinician reviews it
                  </p>
                )}
                <p className="text-caption text-ink-500">
                  {shortDate(r.at)}
                  {r.reason ? ` · ${r.reason}` : ""}
                </p>
                {r.status === "Pending" && (
                  <Button
                    size="sm"
                    variant="danger"
                    className="mt-1 -ml-3"
                    onClick={() => send(portal, { type: "withdraw", id: r.id })}
                  >
                    Withdraw
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </AppCard>
      {sheet === "details" && <DetailsSheet portal={portal} d={d} onClose={() => setSheet(null)} />}
      {sheet === "identity" && <IdentitySheet portal={portal} onClose={() => setSheet(null)} />}
      {sheet === "contact" && <ContactSheet portal={portal} d={d} onClose={() => setSheet(null)} />}
      {sheet === "medical" && <MedicalSheet portal={portal} onClose={() => setSheet(null)} />}
      {sheet === "prefs" && <PrefsSheet portal={portal} d={d} onClose={() => setSheet(null)} />}
    </>
  );
}

function SaveSheet({
  title,
  onClose,
  onSave,
  disabled,
  label = "Save",
  children,
}: {
  title: string;
  onClose: () => void;
  onSave: () => Promise<boolean>;
  disabled?: boolean;
  label?: string;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <AppSheet
      title={title}
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          className="flex-1"
          loading={busy}
          disabled={disabled}
          onClick={async () => {
            setBusy(true);
            const ok = await onSave();
            setBusy(false);
            if (ok) onClose();
          }}
        >
          {label}
        </Button>
      }
    >
      {children}
    </AppSheet>
  );
}

function DetailsSheet({
  portal,
  d,
  onClose,
}: {
  portal: Portal;
  d: PortalDto;
  onClose: () => void;
}) {
  const [preferredName, setName] = useState(d.profile.preferredName);
  const [pronouns, setPronouns] = useState<(typeof pronounOptions)[number] | "">(
    (pronounOptions as readonly string[]).includes(d.profile.pronouns)
      ? (d.profile.pronouns as (typeof pronounOptions)[number])
      : "",
  );
  const [same, setSame] = useState(d.profile.postalSameAsHome);
  const [postal, setPostal] = useState(d.profile.postalSameAsHome ? "" : d.profile.postal);
  const [loc, setLoc] = useState(d.profile.preferredLocation);
  return (
    <SaveSheet
      title="Edit my details"
      onClose={onClose}
      onSave={() =>
        send(portal, {
          type: "profile",
          preferredName,
          pronouns,
          postal,
          postalSameAsHome: same,
          preferredLocation: loc,
        })
      }
    >
      <Label text="Preferred name">
        <input className={field} value={preferredName} onChange={(e) => setName(e.target.value)} />
      </Label>
      <AppChips
        className="mb-3"
        label="Pronouns"
        options={pronounOptions}
        value={pronouns}
        onChange={setPronouns}
      />
      <label className="mb-3 flex items-center gap-2 text-small">
        <input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} /> Postal
        address is the same as home
      </label>
      {!same && (
        <Label text="Postal address">
          <input className={field} value={postal} onChange={(e) => setPostal(e.target.value)} />
        </Label>
      )}
      <AppChips
        className="mb-3"
        label="Preferred visit location"
        options={bookingModes}
        value={
          (bookingModes as readonly string[]).includes(loc)
            ? (loc as (typeof bookingModes)[number])
            : ""
        }
        onChange={setLoc}
      />
      <p className="text-caption text-ink-500">
        Your legal name and date of birth are changed through a request, so our records stay
        accurate.
      </p>
    </SaveSheet>
  );
}

function IdentitySheet({ portal, onClose }: { portal: Portal; onClose: () => void }) {
  const opts = ["Legal first name", "Legal last name", "Date of birth"] as const;
  const [f, setF] = useState<(typeof opts)[number]>("Legal first name");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  return (
    <SaveSheet
      title="Request a correction"
      label="Send for review"
      onClose={onClose}
      disabled={!to.trim()}
      onSave={() => send(portal, { type: "identity", field: f, to, reason })}
    >
      <AppChips
        className="mb-3"
        label="What needs correcting?"
        options={opts}
        value={f}
        onChange={(v) => {
          setF(v);
          setTo("");
        }}
      />
      {f === "Date of birth" ? (
        <DobField value={to} onChange={setTo} />
      ) : (
        <Label text="Correct value">
          <input className={field} value={to} onChange={(e) => setTo(e.target.value)} />
        </Label>
      )}
      <Label text="Why? (optional)" hint="For example: legal name change, typo when referred">
        <input className={field} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Label>
      <p className="text-caption text-ink-500">
        Our team checks identity changes before they apply. Your record stays as it is until then.
      </p>
    </SaveSheet>
  );
}

/** Day, month and year as separate boxes, in Australian order. */
function DobField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [y = "", m = "", d = ""] = value ? value.split("-") : [];
  const set = (dd: string, mm: string, yy: string) =>
    onChange(
      dd && mm && yy.length === 4 ? `${yy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}` : "",
    );
  const [day, setDay] = useState(d);
  const [month, setMonth] = useState(m);
  const [year, setYear] = useState(y);
  const box = (label: string, v: string, max: number, upd: (x: string) => void) => (
    <label className="flex flex-col gap-1">
      <span className="text-caption text-ink-500">{label}</span>
      <input
        aria-label={label}
        className={cn(field, "text-center")}
        inputMode="numeric"
        maxLength={max}
        value={v}
        onChange={(e) => upd(e.target.value.replace(/\D/g, ""))}
      />
    </label>
  );
  return (
    <div className="mb-3">
      <p className="mb-1.5 text-caption font-semibold text-ink-700">Correct date of birth</p>
      <div className="grid grid-cols-[1fr_1fr_1.6fr] gap-2">
        {box("Day", day, 2, (x) => {
          setDay(x);
          set(x, month, year);
        })}
        {box("Month", month, 2, (x) => {
          setMonth(x);
          set(day, x, year);
        })}
        {box("Year", year, 4, (x) => {
          setYear(x);
          set(day, month, x);
        })}
      </div>
    </div>
  );
}

function ContactSheet({
  portal,
  d,
  onClose,
}: {
  portal: Portal;
  d: PortalDto;
  onClose: () => void;
}) {
  const [f, setF] = useState<"Email" | "Mobile phone">("Mobile phone");
  const [to, setTo] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  return (
    <SaveSheet
      title="Change contact details"
      label={sent ? "Verify" : "Send code"}
      onClose={onClose}
      disabled={sent ? code.length !== 6 : to.trim().length < 3}
      onSave={async () => {
        if (!sent) {
          const ok = await send(portal, { type: "contact", field: f, to });
          if (ok) setSent(true);
          return false;
        }
        return send(portal, { type: "verify", field: f, code });
      }}
    >
      {!sent ? (
        <>
          <AppChips
            className="mb-3"
            label="Which one?"
            options={["Mobile phone", "Email"] as const}
            value={f}
            onChange={setF}
          />
          <Label
            text={`New ${f.toLowerCase()}`}
            hint={`Current: ${f === "Email" ? d.profile.email : d.profile.phone || "none"}`}
          >
            <input
              className={field}
              inputMode={f === "Email" ? "email" : "tel"}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Label>
        </>
      ) : (
        <>
          <p className="mb-3 text-small text-ink-700">
            We sent a 6-digit code to <strong>{to}</strong>. Your {f.toLowerCase()} changes once
            it&apos;s verified.
          </p>
          <Label text="Verification code" hint="In this demo the code is 246810.">
            <input
              className={cn(field, "font-mono tracking-[0.3em]")}
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </Label>
        </>
      )}
    </SaveSheet>
  );
}

function MedicalSheet({ portal, onClose }: { portal: Portal; onClose: () => void }) {
  const [text, setText] = useState("");
  return (
    <SaveSheet
      title="Correct my health information"
      label="Send to my clinician"
      onClose={onClose}
      disabled={text.trim().length < 5}
      onSave={() => send(portal, { type: "medical", text })}
    >
      <Label
        text="What is wrong, and what should it say?"
        hint="For example: an allergy, medicine or condition that's out of date"
      >
        <textarea
          className={cn(field, "min-h-28")}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </Label>
      <p className="text-caption text-ink-500">
        Your clinician reviews health-record changes. If they disagree, your request is kept with
        your record.
      </p>
    </SaveSheet>
  );
}

function PrefsSheet({ portal, d, onClose }: { portal: Portal; d: PortalDto; onClose: () => void }) {
  const [channel, setChannel] = useState(d.prefs.channel as (typeof contactChannels)[number]);
  const [time, setTime] = useState(d.prefs.time as (typeof contactTimes)[number]);
  const [language, setLanguage] = useState(d.prefs.language);
  const [interpreter, setInterp] = useState(d.prefs.interpreter as "Yes" | "No" | "Unsure");
  const [acc, setAcc] = useState(d.prefs.accessibility);
  const [reminders, setRem] = useState(d.prefs.reminders);
  return (
    <SaveSheet
      title="Communication preferences"
      onClose={onClose}
      onSave={() =>
        send(portal, {
          type: "prefs",
          channel,
          time,
          language,
          interpreter,
          accessibility: acc,
          reminders,
        })
      }
    >
      <AppChips
        className="mb-3"
        label="Preferred channel"
        options={contactChannels}
        value={channel}
        onChange={setChannel}
      />
      <AppChips
        className="mb-3"
        label="Best time to contact"
        options={contactTimes}
        value={time}
        onChange={setTime}
      />
      <Label text="Preferred language">
        <input className={field} value={language} onChange={(e) => setLanguage(e.target.value)} />
      </Label>
      <AppChips
        className="mb-3"
        label="Do you need an interpreter?"
        options={["Yes", "No", "Unsure"] as const}
        value={interpreter}
        onChange={setInterp}
      />
      <div className="mb-3">
        <p className="mb-1.5 text-caption font-semibold text-ink-700">Accessibility needs</p>
        <div className="flex flex-wrap gap-1.5">
          {accessibilityOptions.map((o) => {
            const on = acc.includes(o);
            return (
              <button
                key={o}
                type="button"
                aria-pressed={on}
                onClick={() => setAcc(on ? acc.filter((x) => x !== o) : [...acc, o])}
                className={cn(
                  "min-h-9 cursor-pointer rounded-full border px-3 text-caption font-semibold",
                  on
                    ? "border-accent-fill bg-accent-tint text-accent"
                    : "border-border-strong text-ink-700",
                )}
              >
                {o}
              </button>
            );
          })}
        </div>
      </div>
      <label className="flex items-center justify-between gap-2 rounded-control border border-border p-3 text-small">
        Visit reminders
        <input type="checkbox" checked={reminders} onChange={(e) => setRem(e.target.checked)} />
      </label>
    </SaveSheet>
  );
}

function FundingView({ portal, d }: { portal: Portal; d: PortalDto }) {
  const [confirm, setConfirm] = useState(false);
  const [withdraw, setWithdraw] = useState<PortalDto["consents"][number] | null>(null);
  const [why, setWhy] = useState("");
  const f = d.funding;
  return (
    <>
      <AppSection
        title="Funding"
        action={f ? <Tag tone={toneFor(f.status)}>{f.status}</Tag> : undefined}
      >
        {!f ? (
          <Note>
            No funding plan is recorded yet. Our team adds it once your NDIS plan is confirmed.
          </Note>
        ) : (
          <>
            <AppFacts
              rows={[
                ["Program", f.program],
                [
                  "NDIS number",
                  <span key="n" className="flex items-center justify-end gap-2">
                    <span className="font-mono">{f.number}</span>
                    {!f.revealed && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="-my-1"
                        onClick={() => setConfirm(true)}
                      >
                        <Glyph icon="show" size={16} /> Show
                      </Button>
                    )}
                  </span>,
                ],
                ["Plan management", f.type],
                ...(f.manager ? ([["Plan manager", f.manager]] as [string, string][]) : []),
                [
                  "Plan dates",
                  `${shortDate(`${f.start}T00:00:00Z`)} to ${shortDate(`${f.end}T00:00:00Z`)}`,
                ],
                ["Checked by our team", f.verified ? "Yes" : "Not yet"],
              ]}
            />
            <p className="flex items-center gap-2 text-small text-ink-500">
              <Glyph icon="lock" size={16} /> Your NDIS number is hidden by default. Viewing it is
              recorded.
            </p>
          </>
        )}
      </AppSection>
      <AppSection title="My Care Team">
        {d.careTeam.length === 0 ? (
          <Note>Your care team appears here once a therapist accepts.</Note>
        ) : (
          <AppList>
            {d.careTeam.map((c) => (
              <AppRow
                key={c.service + c.clinician}
                icon="careTeam"
                tone="accent"
                title={c.service}
                subtitle={c.clinician}
                status={<Tag tone={toneFor(c.status)}>{c.status}</Tag>}
              />
            ))}
          </AppList>
        )}
      </AppSection>
      <AppSection title="Who Can See My Record">
        {d.representatives.length === 0 ? (
          <Note>
            No representatives are recorded. Ask your care team to add a guardian or nominee.
          </Note>
        ) : (
          <ul className="flex flex-wrap gap-3.5">
            {d.representatives.map((r) => {
              const ended = /expired|revoked/i.test(r.status);
              return (
                <li
                  key={r.name + r.role}
                  className={cn(
                    "flex w-36 flex-col items-center text-center",
                    ended && "opacity-60",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-16 items-center justify-center rounded-full text-app-title font-extrabold",
                      ended ? "bg-sunken text-ink-700" : "bg-app-2-tint text-app-2-ink",
                    )}
                  >
                    {r.name
                      .split(" ")
                      .map((w) => w[0])
                      .join("")
                      .slice(0, 2)}
                  </span>
                  <p className="mt-1.5 text-small font-bold text-ink-900">{r.name}</p>
                  <p className="text-caption text-ink-500">
                    {r.relationship || r.role}
                    {r.expires ? ` · until ${shortDate(`${r.expires}T00:00:00Z`)}` : ""}
                  </p>
                  {r.scope.length > 0 && (
                    <p className="text-caption text-ink-500">{r.scope.join(", ")}</p>
                  )}
                  <span className="mt-1.5">
                    <Tag tone={toneFor(r.status)}>{r.status}</Tag>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </AppSection>
      <AppCard title="My consents">
        <ul className="divide-y divide-border">
          {d.consents.map((c) => (
            <li key={c.key} className="py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-2">
                <p className="text-small font-semibold text-ink-900">{c.label}</p>
                <Tag
                  tone={
                    c.state === "Given" ? "healthy" : c.state === "Not asked" ? "outline" : "over"
                  }
                >
                  {c.state}
                </Tag>
              </div>
              <p className="mt-0.5 text-caption text-ink-500">
                {c.help}
                {c.at && c.state !== "Not asked"
                  ? ` Recorded ${shortDate(c.at)}${c.version ? `, version ${c.version}` : ""}.`
                  : ""}
              </p>
              {c.withdrawal ? (
                <p className="mt-1 text-caption text-watch">
                  Withdrawal requested {c.withdrawal}; our team confirms it.
                </p>
              ) : (
                c.state === "Given" && (
                  <Button
                    size="sm"
                    variant="danger"
                    className="mt-1 -ml-3"
                    onClick={() => setWithdraw(c)}
                  >
                    Withdraw consent
                  </Button>
                )
              )}
            </li>
          ))}
        </ul>
      </AppCard>
      {withdraw && (
        <SaveSheet
          title={`Withdraw: ${withdraw.label}`}
          label="Ask to withdraw"
          onClose={() => setWithdraw(null)}
          onSave={() => send(portal, { type: "consent-withdraw", key: withdraw.key, reason: why })}
        >
          <p className="mb-3 text-small text-ink-700">
            Our team confirms the change and tells your clinicians. Anything already done with your
            consent stays on record.
          </p>
          <Label text="Reason (optional)">
            <input className={field} value={why} onChange={(e) => setWhy(e.target.value)} />
          </Label>
        </SaveSheet>
      )}
      {confirm && (
        <SaveSheet
          title="Show your NDIS number?"
          label="Show for 10 minutes"
          onClose={() => setConfirm(false)}
          onSave={() =>
            send(portal, { type: "reveal", confirm: true }, "NDIS number shown for 10 minutes")
          }
        >
          <p className="text-small text-ink-700">
            Make sure no one can see your screen. It hides again after 10 minutes, and we record
            that you viewed it.
          </p>
        </SaveSheet>
      )}
    </>
  );
}

function DocumentsView({ portal, d }: { portal: Portal; d: PortalDto }) {
  const [upload, setUpload] = useState(false);
  const [open, setOpen] = useState<PortalDto["documents"][number] | null>(null);
  return (
    <>
      <AppSection
        title="Shared with Me"
        action={
          <Button size="sm" variant="soft" onClick={() => setUpload(true)}>
            <Glyph icon="upload" size={16} /> Upload
          </Button>
        }
      >
        {d.documents.length === 0 ? (
          <Note>
            Reports and summaries your clinician releases to you appear here. Clinical notes stay
            with your clinicians.
          </Note>
        ) : (
          <AppList>
            {d.documents.map((x) => (
              <AppRow
                key={x.id}
                icon={x.kind === "Agreement" ? "task" : "document"}
                tone={kindTone.document}
                titleLines={2}
                title={
                  <span className="flex items-center gap-1.5">
                    {x.unread && (
                      <i aria-label="New" className="size-2 flex-none rounded-full bg-accent" />
                    )}
                    {x.title}
                  </span>
                }
                subtitle={`${x.kind}${x.version ? ` · ${x.version}` : ""} · ${shortDate(x.date)}`}
                onClick={() => {
                  setOpen(x);
                  if (x.unread) void send(portal, { type: "read", id: x.id }, "Marked as read");
                }}
              />
            ))}
          </AppList>
        )}
      </AppSection>
      <AppSection title="Uploaded by Me">
        {d.uploads.length === 0 ? (
          <Note>
            Upload your NDIS plan, a referral or a previous assessment. PDF, JPG, PNG or Word, up to
            10 MB.
          </Note>
        ) : (
          <AppList>
            {d.uploads.map((u, i) => (
              <AppRow
                key={u.name + i}
                icon="upload"
                tone={kindTone.document}
                title={u.name}
                subtitle={`${u.category} · ${shortDate(u.at)}`}
                status={<Tag tone="watch">In review</Tag>}
              />
            ))}
          </AppList>
        )}
      </AppSection>
      {upload && <UploadSheet portal={portal} onClose={() => setUpload(false)} />}
      {open && (
        <AppSheet title={open.title} onClose={() => setOpen(null)}>
          <AppFacts
            rows={[
              ["Type", open.kind],
              ["Version", open.version || "Current"],
              ["Shared", shortDate(open.date)],
            ]}
          />
          <p className="mt-3 text-small text-ink-700">
            This is the version your clinician released to you. If something looks wrong, ask a
            question from My care or request a health-record correction.
          </p>
        </AppSheet>
      )}
    </>
  );
}

function UploadSheet({ portal, onClose }: { portal: Portal; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState<(typeof docCategories)[number]>("NDIS Plan");
  const [consent, setConsent] = useState(false);
  const bad =
    file && (!(uploadTypes as readonly string[]).includes(file.type) || file.size > MAX_UPLOAD);
  return (
    <SaveSheet
      title="Upload a document"
      label="Upload"
      onClose={onClose}
      disabled={!file || Boolean(bad) || !consent}
      onSave={() =>
        file
          ? send(portal, {
              type: "upload",
              name: file.name,
              mime: file.type,
              size: file.size,
              category,
              consent,
            })
          : Promise.resolve(false)
      }
    >
      <Label text="File" hint="PDF, JPG, PNG or Word, up to 10 MB">
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.docx"
          className={field}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </Label>
      {bad && (
        <p className="-mt-2 mb-3 text-caption text-over">
          That file type or size isn&apos;t accepted.
        </p>
      )}
      <AppChips
        className="mb-3"
        label="What is it?"
        options={docCategories}
        value={category}
        onChange={setCategory}
      />
      <label className="flex items-start gap-2.5 rounded-control border border-border-strong p-3 text-small">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        I&apos;m happy for Medisense to keep this document with my record.
      </label>
    </SaveSheet>
  );
}

function PaymentsView({ portal, d }: { portal: Portal; d: PortalDto }) {
  const [paying, setPaying] = useState<PortalDto["invoices"][number] | null>(null);
  const [open, setOpen] = useState<PortalDto["invoices"][number] | null>(null);
  const due = d.invoices.reduce((s, i) => s + (i.status === "Payment processing" ? 0 : i.due), 0);
  const paid = d.invoices.reduce((s, i) => s + i.paid, 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            ["Balance due", money(due)],
            ["Paid to date", money(paid)],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="rounded-card border border-border/60 bg-surface p-4 shadow-lift">
            <p className="text-caption text-ink-500">{k}</p>
            <p className="mt-1 text-section font-semibold">{v}</p>
          </div>
        ))}
      </div>
      <AppSection title="Invoices">
        {d.invoices.length === 0 ? (
          <Note>
            Invoices for self-funded or self-managed services appear here. NDIA-managed claims
            don&apos;t.
          </Note>
        ) : (
          <AppList>
            {d.invoices.map((i) => (
              <AppRow
                key={i.id}
                icon="invoice"
                tone={kindTone.money}
                title={<span className="font-mono">{i.number}</span>}
                subtitle={`${i.issuedAt ? shortDate(i.issuedAt) : "Not issued"} · ${money(i.total)}${i.payment ? ` · ${i.payment}` : ""}`}
                subtitleLines={2}
                status={
                  <Tag tone={i.due > 0 && i.status === "Issued" ? "watch" : toneFor(i.status)}>
                    {i.due > 0 && ["Issued", "Part-Paid"].includes(i.status)
                      ? `Due ${money(i.due)}`
                      : i.status}
                  </Tag>
                }
                onClick={() => setOpen(i)}
              />
            ))}
          </AppList>
        )}
      </AppSection>
      {paying && <PaySheet portal={portal} inv={paying} onClose={() => setPaying(null)} />}
      {open && !paying && (
        <InvoiceSheet
          portal={portal}
          inv={d.invoices.find((x) => x.id === open.id) ?? open}
          onPay={() => setPaying(open)}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

function InvoiceSheet({
  portal,
  inv,
  onPay,
  onClose,
}: {
  portal: Portal;
  inv: PortalDto["invoices"][number];
  onPay: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const payable = inv.due > 0 && ["Issued", "Part-Paid"].includes(inv.status);
  return (
    <AppSheet
      title={`Invoice ${inv.number}`}
      onClose={onClose}
      footer={
        query ? (
          <>
            <Button className="flex-1" onClick={() => setQuery(false)}>
              Back
            </Button>
            <Button
              variant="primary"
              className="flex-1"
              loading={busy}
              disabled={reason.trim().length < 5}
              onClick={async () => {
                setBusy(true);
                const ok = await send(portal, { type: "dispute", invoiceId: inv.id, reason });
                setBusy(false);
                if (ok) setQuery(false);
              }}
            >
              <Glyph icon="send" size={18} /> Send to Finance
            </Button>
          </>
        ) : (
          <>
            {payable && (
              <Button variant="primary" className="flex-1" onClick={onPay}>
                <Glyph icon="card" size={18} /> Pay {money(inv.due)}
              </Button>
            )}
            {!inv.disputed && (
              <Button className="flex-1" onClick={() => setQuery(true)}>
                Something looks wrong
              </Button>
            )}
          </>
        )
      }
    >
      {query ? (
        <Label
          text="What looks wrong?"
          hint="Finance replies by your preferred channel. Your invoice stays as issued until they do."
        >
          <textarea
            className={cn(field, "min-h-24")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Label>
      ) : (
        <>
          <AppFacts
            rows={[
              [
                "Status",
                <Tag key="s" tone={toneFor(inv.status)}>
                  {inv.status}
                </Tag>,
              ],
              ["Billed to", inv.payer],
              ["Issued", inv.issuedAt ? shortDate(inv.issuedAt) : "Not issued"],
            ]}
          />
          <SubHeading>Services</SubHeading>
          <ul className="divide-y divide-border rounded-control border border-border px-3">
            {inv.lines.map((l, k) => (
              <li key={k} className="flex items-start justify-between gap-3 py-2.5 text-small">
                <span className="min-w-0">
                  <span className="block text-ink-900">{l.description}</span>
                  <span className="text-caption text-ink-500">{shortDate(l.date)}</span>
                </span>
                <span className="flex-none font-medium tabular-nums">{money(l.amount)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 flex flex-col gap-1 text-small">
            {(
              [
                ["Total", money(inv.total)],
                ["Paid", money(inv.paid)],
                ["Balance", money(inv.due)],
              ] as const
            ).map(([k, v]) => (
              <div
                key={k}
                className={cn(
                  "flex justify-between",
                  k === "Balance" && "border-t border-border pt-2 font-semibold",
                )}
              >
                <dt className="text-ink-700">{k}</dt>
                <dd className="tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {inv.payment && (
            <p className="mt-3 rounded-control bg-healthy-bg px-3 py-2 text-caption text-healthy">
              Receipt: {inv.payment} (simulated). Your balance updates once the payment clears.
            </p>
          )}
          {inv.disputed && (
            <p className="mt-3 rounded-control bg-watch-bg px-3 py-2 text-caption text-watch">
              Query raised {inv.disputed}
            </p>
          )}
        </>
      )}
    </AppSheet>
  );
}

function PaySheet({
  portal,
  inv,
  onClose,
}: {
  portal: Portal;
  inv: PortalDto["invoices"][number];
  onClose: () => void;
}) {
  const [method, setMethod] = useState<"Card" | "Bank transfer">("Card");
  return (
    <SaveSheet
      title={`Pay ${inv.number}`}
      label={`Pay ${money(inv.due)}`}
      onClose={onClose}
      onSave={() => send(portal, { type: "pay", invoiceId: inv.id, method })}
    >
      <AppFacts
        rows={[
          ["Invoice total", money(inv.total)],
          ["Already paid", money(inv.paid)],
          ["Due now", money(inv.due)],
        ]}
      />
      <div className="mt-3">
        <AppChips
          className="mb-3"
          label="Pay by"
          options={["Card", "Bank transfer"] as const}
          value={method}
          onChange={setMethod}
        />
      </div>
      <p className="flex items-center gap-1.5 text-caption text-ink-500">
        <Glyph icon="card" size={16} /> Payment is simulated in this demo. Card details are never
        stored by Medisense.
      </p>
    </SaveSheet>
  );
}

function ReferralsView({ portal, d }: { portal: Portal; d: PortalDto }) {
  const [answering, setAnswering] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState<string | null>(null);
  if (d.referrals.length === 0)
    return (
      <AppEmpty icon="task" title="No referrals on file" compact>
        Referrals made with your MRN appear here with their progress.
      </AppEmpty>
    );
  return (
    <>
      {d.referrals.map((r) => (
        <AppCard key={r.ref} title={r.services.map((x) => x.name).join(", ") || "Referral"}>
          <div className="-mt-1 mb-2">
            <Tag tone={toneFor(r.status)}>{r.status}</Tag>
          </div>
          <p className="-mt-1 mb-3 text-caption text-ink-500">
            <span className="font-mono break-all text-ink-700">{r.ref}</span> · sent{" "}
            {shortDate(r.submitted)}
          </p>
          {r.forOther && (
            <p className="mb-3 rounded-control bg-available-bg px-3 py-2.5 text-caption text-available">
              <strong>For {r.forOther}.</strong> You referred them. They manage their own care and
              sign in themselves; you can follow the progress here.
            </p>
          )}
          {r.actionNeeded && (
            <div className="mb-3 rounded-control bg-watch-bg px-3 py-2.5 text-caption text-watch">
              <p className="font-semibold">{r.actionNeeded}</p>
              {r.question && <p className="mt-1 text-ink-700">&ldquo;{r.question}&rdquo;</p>}
              <Button
                size="sm"
                variant="primary"
                className="mt-2"
                onClick={() => setAnswering(r.ref)}
              >
                <Glyph icon="send" size={16} /> Send information
              </Button>
            </div>
          )}
          <ul className="divide-y divide-border">
            {r.services.map((x) => (
              <li
                key={x.name}
                className="flex items-center justify-between gap-2 py-2 text-small first:pt-0 last:pb-0"
              >
                <span className="text-ink-900">{x.name}</span>
                <Tag tone={toneFor(x.status)}>{x.status}</Tag>
              </li>
            ))}
          </ul>
          {r.timeline.length > 0 && (
            <>
              <SubHeading>Progress</SubHeading>
              <ol className="relative ml-2 border-l border-border pl-4">
                {r.timeline.map((t, i) => (
                  <li key={i} className="relative pb-2.5 last:pb-0">
                    <i
                      aria-hidden="true"
                      className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-surface bg-accent"
                    />
                    <p className="text-small font-semibold text-ink-900">{t.status}</p>
                    <p className="text-caption text-ink-500">{shortDate(t.at)}</p>
                  </li>
                ))}
              </ol>
            </>
          )}
          {r.canWithdraw && (
            <Button
              size="sm"
              variant="danger"
              className="mt-3 -ml-3"
              onClick={() => setWithdrawing(r.ref)}
            >
              Withdraw this referral
            </Button>
          )}
        </AppCard>
      ))}
      {answering && (
        <AnswerSheet portal={portal} refNo={answering} onClose={() => setAnswering(null)} />
      )}
      {withdrawing && (
        <WithdrawSheet portal={portal} refNo={withdrawing} onClose={() => setWithdrawing(null)} />
      )}
    </>
  );
}

function AnswerSheet({
  portal,
  refNo,
  onClose,
}: {
  portal: Portal;
  refNo: string;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const bad =
    file && (!(uploadTypes as readonly string[]).includes(file.type) || file.size > MAX_UPLOAD);
  return (
    <SaveSheet
      title="Send information"
      label="Send to our team"
      onClose={onClose}
      disabled={(!text.trim() && !file) || Boolean(bad)}
      onSave={() =>
        send(portal, { type: "referral-answer", ref: refNo, text, file: file?.name ?? "" })
      }
    >
      <Label text="Your answer">
        <textarea
          className={cn(field, "min-h-24")}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </Label>
      <Label text="Attach a document (optional)" hint="PDF, JPG, PNG or Word, up to 10 MB">
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.docx"
          className={field}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </Label>
      {bad && (
        <p className="-mt-2 mb-3 text-caption text-over">
          That file type or size isn&apos;t accepted. Your answer is kept.
        </p>
      )}
      <p className="text-caption text-ink-500">
        Your referral goes back to our team for review once you send this.
      </p>
    </SaveSheet>
  );
}

function WithdrawSheet({
  portal,
  refNo,
  onClose,
}: {
  portal: Portal;
  refNo: string;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <SaveSheet
      title="Withdraw this referral?"
      label="Withdraw referral"
      onClose={onClose}
      disabled={reason.trim().length < 3}
      onSave={() => send(portal, { type: "referral-withdraw", ref: refNo, reason })}
    >
      <p className="mb-3 text-small text-ink-700">
        We&apos;ll stop work on {refNo}. You can make a new referral at any time.
      </p>
      <Label text="Why are you withdrawing it?">
        <input className={field} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Label>
    </SaveSheet>
  );
}
