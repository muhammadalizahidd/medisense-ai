"use client";

import { Clock, MapPin, ShieldCheck, Stethoscope } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { leadOf } from "@/lib/admin-flow/derive";
import {
  checksSummary,
  newPatients,
  regionLabel,
  weekDaysLabel,
  weekHours,
  weekLoad,
  weekOn,
} from "@/lib/admin-flow/people";
import { PRACTITIONER, SERVICE_NAME, type FlowState, type Therapist } from "@/lib/admin-flow/types";
import { Initials } from "../ui";
import { Tag, toneText, type Tone } from "./bits";
import { plainDate, statusLook } from "./therapist-list";

type Stat = { label: string; value: string; sub: string; tone?: Tone; subTone?: Tone };

/** Who a therapist is at a glance: the same card on their own profile and on the staff record. */
export function ProfileCard({
  state,
  t,
  mode,
  actions,
  photo,
}: {
  state: FlowState;
  t: Therapist;
  mode: "self" | "admin";
  actions?: ReactNode;
  /** Replaces the initials, where the person can change their photo. */
  photo?: ReactNode;
}) {
  const load = weekLoad(state, t);
  const checks = checksSummary(t);
  const can = newPatients(t);
  const week = weekOn(t, 0);
  const admin = mode === "admin";
  const stats: Stat[] = [
    ...(admin
      ? [
          {
            label: "Bookings",
            value: can.ok ? "Can take new patients" : "No new patients",
            sub: can.why,
            tone: can.ok ? ("healthy" as const) : ("over" as const),
          },
        ]
      : []),
    {
      label: "Caseload",
      value: `${t.caseload} of ${t.limit}`,
      sub: `${t.room} ${t.room === 1 ? "place" : "places"} open`,
    },
    {
      label: "This week",
      value: `${load.used}% used`,
      sub: admin
        ? `${load.visits} visits · ${load.freeHours} h free`
        : `${load.visits} visits booked`,
    },
    ...(admin
      ? [
          checkStat(),
          {
            label: "Annual leave",
            value: `${t.leave.annual.left} days`,
            sub: `left of ${t.leave.annual.of}`,
          },
        ]
      : [
          {
            label: "Annual leave",
            value: `${t.leave.annual.left} days`,
            sub: `left of ${t.leave.annual.of}`,
          },
          checkStat(),
        ]),
  ];
  function checkStat(): Stat {
    const next = checks.next?.expiryD;
    const sub = checks.expired
      ? `${checks.expired} expired`
      : checks.review
        ? `${checks.review} awaiting review`
        : checks.missing
          ? `${checks.missing} missing`
          : admin && checks.renew && next !== undefined && next !== null
            ? `${checks.renew} renew by ${plainDate(next)}`
            : "verified";
    return {
      label: admin ? "Registration and checks" : "Checks",
      value: `${checks.current} of ${checks.required}`,
      sub,
      subTone:
        checks.expired || checks.missing ? "over" : checks.renew && admin ? "watch" : undefined,
    };
  }
  const meta = [
    ...(admin ? [{ icon: Stethoscope, text: PRACTITIONER[t.discipline] }] : []),
    { icon: MapPin, text: `${regionLabel(t.area)} · starts from ${t.base}` },
    { icon: Clock, text: `${weekDaysLabel(week)} · ${weekHours(week)} h a week` },
    { icon: ShieldCheck, text: `Clinical lead: ${leadOf(state)}` },
  ];
  return (
    <section
      className={cn(
        "rounded-card border border-border bg-surface p-5",
        !admin && "flex flex-wrap items-center gap-x-6 gap-y-5",
      )}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-4">
        {photo ?? (
          <span className="scale-125 p-1.5">
            <Initials name={t.name} size="lg" />
          </span>
        )}
        <div className="min-w-0 flex-1 basis-80">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-h2 font-bold text-ink-900">{t.name}</h1>
            {!admin && <Tag tone="neutral">{SERVICE_NAME[t.discipline]}</Tag>}
            <Tag tone={statusLook[t.status].tone}>{statusLook[t.status].label}</Tag>
            {admin && (
              <Tag tone="neutral">
                {t.employment.split(" · ")[0]} · {t.level}
              </Tag>
            )}
            {t.leaving?.status === "confirmed" && (
              <Tag tone="watch">Leaving {plainDate(t.leaving.lastD)}</Tag>
            )}
          </div>
          <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-small text-ink-700">
            <span>{t.staffId}</span>
            {meta.map((m) => (
              <span key={m.text} className="flex items-center gap-1.5">
                <m.icon className="size-4 flex-none text-ink-500" aria-hidden="true" />
                {m.text}
              </span>
            ))}
          </p>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <dl
        className={cn(
          "grid grid-cols-2 gap-y-4 md:auto-cols-fr md:grid-flow-col md:grid-cols-none md:divide-x md:divide-border",
          admin && "mt-5 border-t border-border pt-4",
        )}
      >
        {stats.map((x, i) => (
          <div key={x.label} className={cn(admin && i === 0 ? "md:pr-5" : "md:px-5")}>
            <dt className="label-caps text-ink-500">{x.label}</dt>
            <dd>
              <span
                className={cn(
                  "mt-0.5 block text-section font-bold whitespace-nowrap",
                  x.tone ? toneText[x.tone] : "text-ink-900",
                )}
              >
                {x.value}
              </span>
              <span
                className={cn("block text-small", x.subTone ? toneText[x.subTone] : "text-ink-500")}
              >
                {x.sub}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
