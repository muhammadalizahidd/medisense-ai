"use client";

import {
  Activity,
  Archive,
  ChevronRight,
  Contact,
  FileClock,
  Info,
  Languages,
  Lock,
  MapPin,
  Pencil,
  ShieldCheck,
  Stethoscope,
  User,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import type { AssessRow } from "@/lib/live/assess";
import type { PatientSummaryDto } from "@/lib/live/patient-summary";
import { ageLabel, birthDate, shortDate, timeOfDay } from "@/lib/live/time";
import type { PlanRow } from "@/lib/live/tplan";
import type { ClientDetailDto } from "@/lib/live/types";
import { Chip } from "../../unified/bits";
import { weekDay } from "../therapy-bits";
import {
  Box,
  Facts,
  consentShort,
  consentTone,
  isMine,
  mainContact,
  shortTherapy,
  type FactRow,
} from "./shared";

const MISSING = "Not recorded";

/** A value, or a muted note that nothing is stored. */
const fact = (name: string, value: string | null | undefined, tone?: FactRow["tone"]): FactRow => ({
  name,
  value: value || MISSING,
  tone: value ? tone : "muted",
});

export function TherapistDetails({
  p,
  summary,
  now,
  onAskAdmin,
  onClinical,
}: {
  p: ClientDetailDto;
  summary: PatientSummaryDto | undefined;
  now: number;
  onAskAdmin: () => void;
  onClinical: (review: boolean) => void;
}) {
  const d = summary?.details;
  const contact = mainContact(summary);
  const clinical = summary?.clinical;
  const age = now ? ageLabel(p.dateOfBirth, new Date(now)) : null;
  const icon = "size-4";
  return (
    <div className="flex flex-col gap-3">
      <div
        role="note"
        className="flex flex-wrap items-center gap-3 rounded-card border border-available bg-available-bg px-5 py-3 text-small text-ink-900"
      >
        <Info className="size-4 flex-none text-available" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          Personal and contact details are kept by admin. You can update{" "}
          <b>clinical context and risks</b> for your patients.
        </span>
        <Button variant="secondary" onClick={onAskAdmin}>
          Ask admin to update
        </Button>
      </div>

      <div className="grid items-stretch gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <Box title="Personal" note="view only" icon={<User className={icon} />}>
          <Facts
            rows={[
              fact("Legal name", p.name),
              fact("Preferred name", d?.preferredName),
              fact(
                "Date of birth",
                p.dateOfBirth ? `${birthDate(p.dateOfBirth)}${age ? ` · ${age}` : ""}` : "",
              ),
              fact("Pronouns", d?.pronouns),
              fact("MRN", p.mrn),
            ]}
          />
        </Box>
        <Box title="Contact & address" note="view only" icon={<MapPin className={icon} />}>
          <Facts
            rows={[
              fact(
                "Main contact",
                contact
                  ? `${contact.name} (${(contact.relationship || contact.role).toLowerCase()})`
                  : "",
              ),
              fact("Phone", p.phone || contact?.phone),
              d?.street
                ? fact("Address", `${d.street}, ${d.suburb} ${d.postcode}`)
                : { name: "Address", value: `${p.suburb} · street to confirm`, tone: "watch" },
              fact("Preferred contact", d?.contactMode),
              fact("Best time", d?.contactTime),
            ]}
          />
        </Box>
        <Box title="Communication & access" note="view only" icon={<Languages className={icon} />}>
          <Facts
            rows={[
              fact("Language", d?.language),
              fact("Interpreter", d ? (d.interpreter ? "Needed" : "Not needed") : ""),
              fact("Accessibility", d?.accessibility.join(", ")),
              fact("Visit notes", p.notes || d?.accessibilityNotes),
            ]}
          />
        </Box>
        <Box title="Contacts & authority" note="view only" icon={<Contact className={icon} />}>
          {summary?.contacts.length ? (
            <Facts
              rows={summary.contacts.map((c) => ({
                name: `${c.name} · ${(c.relationship || c.role).toLowerCase()}`,
                value:
                  c.state === "Expired"
                    ? `Authority expired${c.authorityExpires ? ` ${shortDate(c.authorityExpires)}` : ""}`
                    : c.responsibilities.join(" · ") || c.state,
                tone: c.state === "Expired" ? "over" : "healthy",
              }))}
            />
          ) : (
            <p className="text-small text-ink-500">No contacts on file.</p>
          )}
        </Box>
        <Box title="Consent" note="view only" icon={<ShieldCheck className={icon} />}>
          {summary?.consents.length ? (
            <Facts
              rows={summary.consents.map((c) => ({
                name: consentShort[c.key] ?? c.label,
                value: c.state,
                tone: consentTone(c.state),
              }))}
            />
          ) : (
            <p className="text-small text-ink-500">No consent recorded.</p>
          )}
        </Box>
        <Box
          title="Clinical context"
          icon={<Stethoscope className={icon} />}
          className="border-2 border-accent-fill"
          aside={
            <Chip tone="healthy">
              <Pencil className="size-3" aria-hidden="true" /> You can edit
            </Chip>
          }
        >
          <Facts
            rows={[
              clinical?.risksReviewed
                ? {
                    name: "Risks",
                    value: p.precautions || "None recorded",
                  }
                : {
                    name: "Risks",
                    value: p.precautions ? `${p.precautions} · not reviewed` : "Not reviewed",
                    tone: "watch",
                  },
              fact("Diagnosis", clinical?.diagnosis),
              fact("Medicines", clinical?.medicines),
              fact("Allergies", clinical?.allergies),
              fact(
                "Last updated",
                clinical?.updated
                  ? `${clinical.updated.byName} · ${weekDay(clinical.updated.at)}`
                  : "",
              ),
            ]}
          />
          <div className="mt-3 flex gap-2">
            <Button variant="primary" disabled={!summary} onClick={() => onClinical(true)}>
              Review risks
            </Button>
            <Button variant="secondary" disabled={!summary} onClick={() => onClinical(false)}>
              Edit
            </Button>
          </div>
        </Box>
      </div>
      <p className="flex items-center gap-2 text-caption text-ink-500">
        <Lock className="size-3.5" aria-hidden="true" />
        Funding, service agreements and app access are admin only · every view and change is logged
      </p>
    </div>
  );
}

const filters = ["Important", "Clinical", "Visits", "Tasks", "Consent", "Everything"] as const;
type Filter = (typeof filters)[number];

const kinds: Record<Exclude<Filter, "Everything">, RegExp> = {
  Important:
    /signed|overdue|change request|changed the visit|sent|cancel|did not attend|risks reviewed|reviewed risks|uploaded|discharg/i,
  Clinical: /assessment|plan|note|goal|report|risk|clinical|signed|review/i,
  Visits: /visit|session|attend|cancel|book|check|moved/i,
  Tasks: /task|CT-\d/i,
  Consent: /consent/i,
};

const dotFor = (action: string, otherTherapist: boolean) =>
  otherTherapist
    ? "bg-available"
    : /overdue|did not|cancel|declin/i.test(action)
      ? "bg-over-dot"
      : /request|waiting|draft|due/i.test(action)
        ? "bg-watch-dot"
        : "bg-healthy-dot";

export function TherapistHistory({
  p,
  me,
  plans,
  assessments,
}: {
  p: ClientDetailDto;
  me: string | undefined;
  plans: PlanRow[];
  assessments: AssessRow[];
}) {
  const own = p.needs.find((n) => isMine(n.therapistName, me))?.discipline;
  const [filter, setFilter] = useState<Filter>("Important");
  const [therapy, setTherapy] = useState<string | null>(null);
  const [limit, setLimit] = useState(12);
  const chosen = therapy ?? own ?? "all";

  const others = new Set(
    p.needs.map((n) => n.therapistName).filter((n): n is string => Boolean(n) && n !== me),
  );
  const shown = p.activity.filter((a) => filter === "Everything" || kinds[filter].test(a.action));
  const days = shown.slice(0, limit).reduce<[string, typeof shown][]>((acc, a) => {
    const day = shortDate(a.at);
    const last = acc.at(-1);
    if (last?.[0] === day) last[1].push(a);
    else acc.push([day, [a]]);
    return acc;
  }, []);

  const records = [
    ...plans.flatMap((x) =>
      x.id
        ? [
            {
              id: x.id,
              discipline: x.discipline,
              title: `Treatment plan · ${x.ref} v${x.version}`,
              sub: `${x.achieved} of ${x.goals} goals met · ${x.clinician}`,
              state: x.state as string,
              href: `/therapist/plans/${x.id}`,
            },
          ]
        : [],
    ),
    ...assessments
      .filter((a) => a.signedAt)
      .map((a) => ({
        id: a.id,
        discipline: a.discipline as string,
        title: `${a.purpose} · ${a.ref}`,
        sub: `${weekDay(a.signedAt)} · ${a.clinician}`,
        state: "Signed",
        href: `/therapist/assessments/${a.id}?tab=report`,
      })),
  ].filter((r) => chosen === "all" || r.discipline === chosen);
  const groups = [...new Set(records.map((r) => r.discipline))];

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <Box
        title="Previous records"
        note="read only"
        icon={<Archive className="size-4" />}
        aside={
          <span className="block w-44">
            <Select
              aria-label="Therapy"
              value={chosen}
              onChange={(e) => setTherapy(e.target.value)}
            >
              <option value="all">Therapy: all</option>
              {p.needs.map((n) => (
                <option key={n.id} value={n.discipline}>
                  Therapy: {shortTherapy(n.discipline)}
                </option>
              ))}
            </Select>
          </span>
        }
      >
        {records.length === 0 && <p className="text-small text-ink-500">No earlier records.</p>}
        {groups.map((g) => (
          <section key={g} className="mt-3 first:mt-0">
            <h3 className="border-b border-border pb-1.5 text-small font-bold text-ink-900">{g}</h3>
            <ul className="divide-y divide-border">
              {records
                .filter((r) => r.discipline === g)
                .map((r) => (
                  <li key={r.id}>
                    <Link href={r.href} className="flex items-center gap-3 py-2.5 hover:bg-sunken">
                      <span className="flex size-9 flex-none items-center justify-center rounded-control bg-sunken text-ink-500">
                        <FileClock className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-body text-ink-900">{r.title}</span>
                        <span className="block text-caption text-ink-500">{r.sub}</span>
                      </span>
                      <Chip tone={r.state === "Signed" ? "healthy" : "neutral"}>{r.state}</Chip>
                      <ChevronRight className="size-4 text-ink-500" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))}
        {p.referrals.length > 0 && (
          <section className="mt-3">
            <h3 className="border-b border-border pb-1.5 text-small font-bold text-ink-900">
              Referrals
            </h3>
            <ul className="divide-y divide-border">
              {p.referrals.map((r) => (
                <li key={r.id} className="py-2.5 font-mono text-small text-ink-900">
                  {r.reference}
                </li>
              ))}
            </ul>
          </section>
        )}
        <ButtonLink
          href={`/therapist/records/${p.id}`}
          variant="secondary"
          size="sm"
          className="mt-3"
        >
          Open clinical record
        </ButtonLink>
      </Box>

      <Box title="Activity" note="newest first" icon={<Activity className="size-4" />}>
        <div role="group" aria-label="Activity type" className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(f);
                setLimit(12);
              }}
              className={cn(
                "h-9 cursor-pointer rounded-control border px-3.5 text-small font-semibold",
                filter === f
                  ? "border-accent-fill bg-accent-tint text-accent"
                  : "border-border text-ink-900 hover:bg-sunken",
              )}
            >
              {f}
            </button>
          ))}
        </div>
        {days.length === 0 && <p className="mt-3 text-small text-ink-500">Nothing here.</p>}
        {days.map(([day, list]) => (
          <section key={day} className="mt-4">
            <h3 className="border-b border-border pb-1.5 text-small font-bold text-ink-900">
              {day}
            </h3>
            <ol className="divide-y divide-border">
              {list.map((a) => (
                <li key={a.id} className="flex items-start gap-3 py-2.5 text-small">
                  <span className="w-16 flex-none text-caption font-semibold text-ink-500">
                    {timeOfDay(a.at)}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1.5 size-2.5 flex-none rounded-full",
                      dotFor(a.action, others.has(a.actor)),
                    )}
                  />
                  <span className="min-w-0">
                    <span className="text-ink-900">{a.action}</span>{" "}
                    <span data-no-photo className="text-caption text-ink-500">
                      {a.actor}
                      {others.has(a.actor) ? " · view only" : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ))}
        {shown.length > limit && (
          <div className="mt-3 text-center">
            <Button variant="secondary" onClick={() => setLimit(limit + 20)}>
              Show older
            </Button>
          </div>
        )}
      </Box>
    </div>
  );
}
