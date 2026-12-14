"use client";

import { Check, ChevronLeft, ChevronRight, House, TriangleAlert, Video } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import type { AssessDto } from "@/lib/live/assess";
import { useResource } from "@/lib/live/client";
import { escalations, type OtFlow } from "@/lib/live/ot-flow";
import type { PlanFullDto } from "@/lib/live/tplan";
import type { ClientDetailDto } from "@/lib/live/types";
import { LiveBadge } from "../bits";
import { dayOnly } from "../ops-bits";
import { Chip } from "./bits";
import { isDraft, planDay } from "./plan-bits";

/** "Occupational Therapy" reads as "Occupational therapy" after a name. */
const sentence = (d: string) => d.charAt(0) + d.slice(1).toLowerCase();

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** The way the team writes it on the line under the name. */
const short = (d: string) => (d === "Occupational Therapy" ? "OT" : sentence(d));

/** The same gutter as the page, because the header runs edge to edge. */
const gutter = "px-4 md:px-6 xl:px-10";

/**
 * The top of the workspace: where this is, who the patient is and how far the treatment has come.
 * It only shows what is already on the record. The tab bar joins on underneath.
 */
export function AssessHeader({
  a,
  f,
  plan,
  done,
  base,
}: {
  a: AssessDto;
  f: OtFlow;
  plan: PlanFullDto | null;
  done: number;
  base: string;
}) {
  const p = a.profile;
  const patientHref = base.startsWith("/care")
    ? `/care/${a.clientId}`
    : `/therapist/patients/${a.clientId}`;
  // Funding isn't on the assessment; the line simply leaves it out until (or unless) it loads.
  const patient = useResource<{ client: ClientDetailDto }>(`/api/care/patients/${a.clientId}`);
  const precautions = f.precautions.filter((x) => x !== "None" && x !== p.precautions);
  const visit = f.visitType || (a.mode === "Home" ? "Home visit" : a.mode);
  const VisitIcon = visit === "Telehealth" ? Video : House;
  return (
    <section className="bg-surface">
      <nav
        aria-label="Breadcrumb"
        className={cn(
          gutter,
          "flex min-h-12 flex-wrap items-center gap-x-1.5 gap-y-1 border-b border-border py-2 text-small",
        )}
      >
        <Link
          href={base}
          className="mr-1.5 inline-flex items-center gap-0.5 text-ink-500 hover:text-ink-900"
        >
          <ChevronLeft className="size-3.5" aria-hidden="true" /> Back
        </Link>
        <Link href={base} className="font-medium text-accent hover:underline">
          Clinical work
        </Link>
        <ChevronRight className="size-3.5 text-ink-500" aria-hidden="true" />
        <span aria-current="page" className="font-semibold text-ink-900">
          {a.participant} · {sentence(a.discipline)}
        </span>
        <span className="ml-auto">
          <LiveBadge />
        </span>
      </nav>

      <div className={cn(gutter, "flex items-center gap-4 py-5")}>
        <span
          aria-hidden="true"
          className="flex size-11.5 flex-none items-center justify-center rounded-full bg-avatar text-body font-bold text-on-avatar max-sm:hidden"
        >
          {initials(a.participant)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <h1 data-no-photo className="text-h2 font-bold text-ink-900">
              <Link href={patientHref} className="hover:underline">
                {a.participant}
              </Link>
            </h1>
            {!(a.signed && plan) && (
              <Chip tone={a.signed ? "healthy" : a.status === "Cancelled" ? "neutral" : "watch"}>
                Assessment {a.signed ? "signed" : a.status.toLowerCase()}
              </Chip>
            )}
            {plan && (
              <Chip tone={livePlan(plan) ? "healthy" : isDraft(plan) ? "watch" : "neutral"}>
                Plan {plan.state === "Draft" ? "in draft" : plan.state.toLowerCase()}
              </Chip>
            )}
            {f.consentAssess ? (
              <Chip tone="healthy">
                <Check className="size-3" strokeWidth={3} aria-hidden="true" /> Consent
              </Chip>
            ) : (
              <Chip tone="watch">Consent not recorded</Chip>
            )}
          </div>
          <p className="mt-1 text-body text-ink-500">
            {[
              a.participantId,
              p.age !== null ? `${p.age} years` : "Age not recorded",
              p.suburb,
              patient.data?.client.funding,
              `${short(a.discipline)} with ${a.clinician}`,
            ]
              .filter(Boolean)
              .join(" · ")}
            {visit && (
              <>
                {" · "}
                <VisitIcon className="inline size-3.5 align-[-0.125em]" aria-hidden="true" />{" "}
                {visit}
              </>
            )}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {[
              ...escalations(f).map((x) => x.text),
              ...(p.precautions ? [p.precautions] : []),
              ...precautions,
            ].map((x) => (
              <Chip key={x} tone="over">
                <TriangleAlert className="size-3 flex-none" strokeWidth={2.5} aria-hidden="true" />
                <span>
                  <span className="sr-only">Precaution: </span>
                  {x}
                </span>
              </Chip>
            ))}
            <Chip>Reason: {p.reason || "not recorded"}</Chip>
          </div>
        </div>
      </div>

      <Journey a={a} f={f} plan={plan} done={done} />
    </section>
  );
}

const livePlan = (plan: PlanFullDto) =>
  ["Active", "Under Review", "Paused", "Completed"].includes(plan.state);

/** The whole treatment as five bars, from this assessment to discharge. */
function Journey({
  a,
  f,
  plan,
  done,
}: {
  a: AssessDto;
  f: OtFlow;
  plan: PlanFullDto | null;
  done: number;
}) {
  const planned = plan?.ot.sessions ?? 0;
  const booked = plan?.booked ?? 0;
  const live = plan ? livePlan(plan) : false;
  const reviewed = Boolean(f.review.signed);
  const leaving = !reviewed && f.review.outcome === "Discharge";
  const discharged = reviewed && f.review.outcome === "Discharge";
  const steps: { label: string; sub: string; ok: boolean; half?: boolean }[] = [
    {
      label: "Assessment",
      sub: a.signed ? `Signed ${dayOnly(a.signed.at)}` : sentence(a.status),
      ok: Boolean(a.signed),
    },
    {
      label: "Treatment plan",
      sub: plan
        ? live
          ? `${plan.state} · v${plan.version}`
          : plan.state
        : a.signed
          ? "Not started"
          : "After signing",
      ok: live,
    },
    {
      label: "Sessions",
      sub:
        planned && live && booked >= planned
          ? `${done} of ${planned} attended`
          : planned
            ? `${booked} of ${planned} booked · ${done} done`
            : booked
              ? `${booked} booked · ${done} done`
              : plan && isDraft(plan)
                ? "After signing"
                : "—",
      ok: planned > 0 && done >= planned,
    },
    {
      label: "Review",
      sub: reviewed
        ? f.review.outcome || "Signed"
        : live && plan?.reviewDate
          ? `Due ${planDay(plan.reviewDate)}`
          : "—",
      ok: reviewed,
    },
    {
      label: "Discharge",
      sub: discharged ? "Discharged" : leaving ? "In progress" : "—",
      ok: discharged,
      half: leaving,
    },
  ];
  // Discharge is an outcome, not the next job, so it never shows as under way.
  const current = steps.slice(0, -1).findIndex((x) => !x.ok);
  return (
    <ol
      aria-label="Treatment progress"
      className={cn(
        gutter,
        "grid grid-cols-2 gap-x-3 gap-y-4 border-y border-border py-4.5 sm:grid-cols-5",
      )}
    >
      {steps.map((x, i) => (
        <li key={x.label} aria-current={i === current ? "step" : undefined}>
          <span className="block h-1.5 overflow-hidden rounded-full bg-sunken">
            <span
              className="block h-full rounded-full bg-accent-fill"
              style={{ width: x.ok ? "100%" : i === current || x.half ? "50%" : "0%" }}
            />
          </span>
          <span
            className={cn(
              "mt-2 block text-body",
              i === current ? "font-bold text-ink-900" : x.ok ? "text-ink-900" : "text-ink-500",
            )}
          >
            {x.label}
          </span>
          <span className="block text-small text-ink-500">{x.sub}</span>
        </li>
      ))}
    </ol>
  );
}
