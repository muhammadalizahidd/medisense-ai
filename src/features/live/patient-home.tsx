"use client";

import type { ReactNode } from "react";

import {
  BellRing,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Check,
  Clock,
  HeartHandshake,
  MessageCircle,
  RefreshCw,
  Star,
  Stethoscope,
} from "lucide-react";
import { Avatar } from "@/components/ui/premium";
import { Tag } from "@/components/ui/tag";
import {
  AppCard,
  AppEmpty,
  AppHeader,
  AppHeroCard,
  AppListCard,
  AppRow,
  AppSection,
  DateTile,
  heroIconButton,
  heroPillButton,
  kindTone,
  ProfileButton,
} from "@/features/mobile/phone-frame";
import { useLiveStatus, useNow } from "@/lib/live/client";
import { practitioner } from "@/lib/live/catalogue";
import { brisbaneDay, shortDate, slotLabel, timeOfDay } from "@/lib/live/time";
import type { AppointmentDto, ClientHomeDto, ConversationDto, NeedDto } from "@/lib/live/types";
import { cn } from "@/lib/cn";
import { Skeleton } from "./bits";

const DAY = 86_400_000;

function greeting(now: number | null) {
  if (now === null) return "Welcome back";
  const hour = new Date(now + 10 * 3_600_000).getUTCHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function countdown(start: string, now: number | null) {
  if (now === null) return null;
  const days = Math.round(
    (brisbaneDay(new Date(start)).getTime() - brisbaneDay(new Date(now)).getTime()) / DAY,
  );
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

function NextVisit({
  visit,
  now,
  onMessage,
  onChange,
}: {
  visit: AppointmentDto;
  now: number | null;
  onMessage?: () => void;
  onChange: () => void;
}) {
  const soon = countdown(visit.start, now);
  return (
    <AppHeroCard
      label="Your next visit"
      icon={CalendarDays}
      chip={soon}
      watermark={CalendarDays}
      footer={
        <>
          <Avatar name={visit.therapistName} size={44} className="ring-2 ring-on-accent/30" />
          <span className="min-w-0 flex-1">
            <span className="block text-body leading-5 font-semibold">{visit.therapistName}</span>
            <span className="block text-small opacity-85">Your clinician</span>
          </span>
          {onMessage && (
            <button
              type="button"
              onClick={onMessage}
              aria-label={`Message ${visit.therapistName}`}
              className={heroIconButton}
            >
              <MessageCircle className="size-5" aria-hidden="true" />
            </button>
          )}
          <button type="button" onClick={onChange} className={heroPillButton}>
            <RefreshCw className="size-4.5" aria-hidden="true" />
            Change
          </button>
        </>
      }
    >
      <div className="flex items-center gap-4">
        <DateTile iso={visit.start} />
        <div className="min-w-0 flex-1 border-l border-on-accent/25 pl-4">
          <p className="flex items-center gap-2 text-app-figure font-bold">
            <Clock className="size-5.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
            {timeOfDay(visit.start)}
          </p>
          <p className="mt-1.5 flex items-center gap-2 text-body">
            <Stethoscope className="size-5.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
            <span className="min-w-0 truncate">{visit.discipline}</span>
          </p>
          {visit.series && (
            <p className="mt-1 pl-7.5 text-caption opacity-85">
              Visit {visit.series.index} of {visit.series.total}
            </p>
          )}
        </div>
      </div>
    </AppHeroCard>
  );
}

function todayLabel(now: number | null) {
  if (now === null) return "Medisense";
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
}

/** Where one service is on its way to the first visit, as a vertical timeline. */
function Journey({ need }: { need: NeedDto }) {
  const asked = need.status === "waiting";
  const steps = [
    { title: "Referral approved", detail: "Your care team has approved this service." },
    {
      title: asked ? `${need.therapistName ?? "A therapist"} asked` : "Finding your therapist",
      detail: asked
        ? "Chosen for their experience and availability near you."
        : "We're matching you with the right clinician for your needs.",
    },
    {
      title: "Therapist confirms",
      detail: "You'll see who they are here, and can message them straight away.",
    },
    { title: "First visit booked", detail: "The date and time appear on your home screen." },
  ];
  const current = asked ? 2 : 1;
  return (
    <section className="mb-3 overflow-hidden rounded-card border border-border bg-surface shadow-lift">
      <header className="flex items-start gap-3 border-b border-border px-4 py-3.5">
        <span
          aria-hidden="true"
          className="flex size-10 flex-none items-center justify-center rounded-control bg-accent-tint text-accent"
        >
          <HeartHandshake className="size-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-small leading-5 font-semibold text-ink-900">{need.support}</h3>
          <p className="truncate text-caption text-ink-500">
            {need.frequency} · {need.location}
          </p>
        </div>
        <Tag tone={asked ? "watch" : "neutral"}>{asked ? "Confirming" : "Matching"}</Tag>
      </header>
      <ol className="px-4 pt-4 pb-1">
        {steps.map((step, i) => {
          const done = i < current;
          const now = i === current;
          return (
            <li key={step.title} className="relative flex gap-3 pb-4 last:pb-3">
              {i < steps.length - 1 && (
                <i
                  aria-hidden="true"
                  className={cn(
                    "absolute top-6 bottom-0 left-[11px] w-0.5 rounded-full",
                    done ? "bg-accent-fill" : "bg-border",
                  )}
                />
              )}
              <span
                aria-hidden="true"
                className={cn(
                  "relative flex size-6 flex-none items-center justify-center rounded-full text-label font-bold",
                  done && "bg-accent-fill text-on-accent",
                  now && "bg-surface text-accent ring-2 ring-accent-fill",
                  !done && !now && "bg-sunken text-ink-500",
                )}
              >
                {done ? (
                  <Check className="size-3.5" strokeWidth={3} />
                ) : now ? (
                  <i className="size-2 animate-pulse rounded-full bg-accent-fill" />
                ) : (
                  i + 1
                )}
              </span>
              <div className="min-w-0 pt-0.5">
                <p
                  className={cn(
                    "text-small leading-5",
                    done || now ? "font-semibold text-ink-900" : "font-medium text-ink-500",
                  )}
                >
                  {step.title}
                  <span className="sr-only">
                    {done ? " (done)" : now ? " (in progress)" : " (to come)"}
                  </span>
                </p>
                {now && <p className="mt-0.5 text-caption text-ink-700">{step.detail}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {asked && need.therapistName && (
        <footer className="flex items-center gap-3 border-t border-border bg-canvas px-4 py-3">
          <Avatar name={need.therapistName} size={32} />
          <p className="min-w-0 flex-1 text-caption text-ink-700">
            <span className="block font-semibold text-ink-900">{need.therapistName}</span>
            Reviewing your request
          </p>
        </footer>
      )}
    </section>
  );
}

/** Three numbers at a glance: services, visits booked, unread messages. */
/** The patient's home: the next visit, their care team, anything waiting, and visits to rate. */
export function PatientHome({
  top,
  first,
  data,
  conversations,
  onChat,
  onChange,
  onRate,
  onOpenVisits,
  onTab,
}: {
  top?: ReactNode;
  first: string;
  data: ClientHomeDto | null;
  conversations: ConversationDto[];
  onChat: (id: string) => void;
  onChange: (visit: AppointmentDto) => void;
  onRate: (visit: AppointmentDto) => void;
  onOpenVisits: () => void;
  onTab: (tab: string) => void;
}) {
  const now = useNow();
  const status = useLiveStatus();
  const unreadFor = (id: string | null) => conversations.find((c) => c.id === id)?.unread ?? 0;
  const next = data?.upcoming[0];
  const chatFor = (therapistName: string) =>
    data?.team.find((t) => t.therapistName === therapistName)?.conversationId ?? null;
  const waiting = data?.needs.filter((n) => n.status !== "assigned") ?? [];

  return (
    <>
      <AppHeader
        variant="landing"
        eyebrow={todayLabel(now)}
        title={greeting(now)}
        name={first}
        onBell={() => onTab("messages")}
        bellCount={conversations.reduce((sum, c) => sum + c.unread, 0)}
        aside={
          <ProfileButton
            name={data?.name ?? first}
            kind="patient"
            live={status === "live"}
            onClick={() => onTab("me")}
          />
        }
      />
      <div className="px-4 pb-4">
        {!data ? (
          <>
            <Skeleton className="mb-3 h-20" />
            <Skeleton className="mb-3 h-36" />
            <Skeleton className="h-24" />
          </>
        ) : (
          <>
            {next ? (
              <NextVisit
                visit={next}
                now={now}
                onMessage={
                  chatFor(next.therapistName)
                    ? () => onChat(chatFor(next.therapistName) ?? "")
                    : undefined
                }
                onChange={() => onChange(next)}
              />
            ) : (
              !data.discharged &&
              waiting.length === 0 && (
                <AppEmpty icon={CalendarClock} title="No visits booked yet">
                  {data.needs.length === 0
                    ? "There are no services on your record yet. Once your care team adds one, it shows here."
                    : "Your next visit will appear here as soon as it's booked."}
                </AppEmpty>
              )
            )}

            {data.discharged && (
              <AppCard title="Your care has finished">
                <p className="text-small text-ink-700">
                  {data.discharged.reason}. Thank you for choosing Medisense. Your visits and notes
                  stay here.
                </p>
              </AppCard>
            )}
            {top}
            {data.toRate.length > 0 && (
              <AppListCard label="Visits to rate">
                {data.toRate.map((v) => (
                  <AppRow
                    key={v.id}
                    icon={Star}
                    tone="amber"
                    title="How was your visit?"
                    subtitle={`${v.therapistName.split(" ")[0]} · ${shortDate(v.start)}`}
                    onClick={() => onRate(v)}
                  />
                ))}
              </AppListCard>
            )}

            {data.team.length > 0 && (
              <>
                <AppSection title="Your care team" />
                <AppListCard>
                  {data.team.map((t) => {
                    const unread = unreadFor(t.conversationId);
                    return (
                      <AppRow
                        key={t.therapistName}
                        leading={<Avatar name={t.therapistName} size={48} />}
                        title={t.therapistName}
                        subtitle={`Your ${practitioner[t.discipline].toLowerCase()}`}
                        disabled={!t.conversationId}
                        onClick={() => t.conversationId && onChat(t.conversationId)}
                        trailing={
                          unread > 0 ? (
                            <span className="flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-over-dot px-1.5 text-label font-bold text-surface">
                              {unread}
                            </span>
                          ) : (
                            <MessageCircle
                              className="size-6 flex-none text-accent"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          )
                        }
                      />
                    );
                  })}
                </AppListCard>
              </>
            )}

            {waiting.length > 0 && (
              <>
                <AppSection
                  title={next ? "Also getting started" : "Getting you started"}
                  action={
                    <span className="text-caption text-ink-500">{waiting.length} in progress</span>
                  }
                />
                {waiting.map((n) => (
                  <Journey key={n.id} need={n} />
                ))}
                <div className="mb-3 flex gap-3 rounded-card bg-accent-tint px-4 py-3.5">
                  <BellRing className="mt-0.5 size-4.5 flex-none text-accent" aria-hidden="true" />
                  <p className="text-caption leading-5 text-ink-700">
                    <span className="block font-semibold text-ink-900">
                      Nothing for you to do right now
                    </span>
                    We&apos;ll let you know the moment a therapist confirms. You can message your
                    care team any time.
                  </p>
                </div>
              </>
            )}

            {data.upcoming.length > 1 && (
              <AppListCard>
                <AppRow
                  icon={CalendarCheck}
                  tone={kindTone.visit}
                  title={`${data.upcoming.length - 1} more visits booked`}
                  meta={next && <span className="text-caption">after {slotLabel(next.start)}</span>}
                  onClick={onOpenVisits}
                />
              </AppListCard>
            )}
          </>
        )}
      </div>
    </>
  );
}
