"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { AppFacts, AppList, AppRow, AppSection, Glyph } from "@/features/mobile/ui";
import { ageLabel, shortDate, slotLabel } from "@/lib/live/time";
import type { ClientDetailDto } from "@/lib/live/types";
import { StageTag } from "./bits";
import type { PatientWork } from "./patient-actions";

/**
 * The patient record as the phone app shows it: who they are, what matters now, and a row into
 * each part of Work that holds the rest. Editing and actions live on those pages.
 */
export function PatientBrief({
  client,
  work,
  now,
}: {
  client: ClientDetailDto;
  work: PatientWork;
  now: number;
}) {
  const router = useRouter();
  const query = useSearchParams()?.toString();
  const go = (href: string) => router.push(query ? `${href}?${query}` : href);
  const age = now ? ageLabel(client.dateOfBirth, new Date(now)) : null;
  const next = client.appointments
    .filter((a) => a.status === "booked" && new Date(a.start).getTime() > now)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  const assessment = work.assessments.get(client.id)?.[0];
  const plan = work.plans.get(client.id)?.find((p) => p.id);
  const referral = client.referrals[0];
  const team = client.needs
    .filter((n) => n.therapistName)
    .map((n) => `${n.therapistName} (${n.support})`);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col items-start gap-1">
        <h1 className="type-app-large text-ink-900">{client.name}</h1>
        <p className="text-body text-ink-500">
          {[age, client.suburb, client.funding].filter(Boolean).join(" · ")}
        </p>
        {client.mrn && <p className="font-mono text-caption text-ink-500">{client.mrn}</p>}
        <div className="mt-1">
          <StageTag stage={client.stage} />
        </div>
      </header>

      {client.precautions && (
        <section
          aria-label="Precautions"
          className="flex gap-3 rounded-card border border-over bg-over-bg p-4 text-body"
        >
          <Glyph icon="alert" size={20} className="text-over" />
          <p className="min-w-0 text-ink-900">
            <strong className="block text-over">Precaution</strong>
            {client.precautions}
          </p>
        </section>
      )}
      {client.discharged && (
        <p role="status" className="rounded-card bg-sunken p-4 text-body text-ink-700">
          <strong>Discharged</strong> {shortDate(client.discharged.at)}: {client.discharged.reason}
        </p>
      )}

      <AppFacts
        rows={[
          ["Next visit", next ? slotLabel(next.start) : "None booked"],
          ["Care team", team.join(", ") || "Not assigned yet"],
          [
            "Phone",
            client.phone ? (
              <a key="phone" href={`tel:${client.phone.replace(/\s/g, "")}`}>
                {client.phone}
              </a>
            ) : (
              ""
            ),
          ],
          [
            "Emergency contact",
            client.emergencyContact
              ? `${client.emergencyContact.name} · ${client.emergencyContact.phone}`
              : "",
          ],
        ]}
      />

      <AppSection title="Open in Work">
        <AppList>
          <AppRow
            icon="visits"
            tone="blue"
            title="Schedule"
            subtitle={next ? "Visits and bookings" : "Book a visit"}
            onClick={() => go("/care/schedule")}
          />
          <AppRow
            icon="task"
            tone="teal"
            title="Assessment"
            subtitle={assessment ? `${assessment.status} · ${assessment.progress}%` : "None yet"}
            onClick={() =>
              go(assessment ? `/care/assessments/${assessment.id}` : "/care/assessments")
            }
          />
          <AppRow
            icon="goal"
            tone="green"
            title="Treatment plan"
            subtitle={plan ? `${plan.state} · version ${plan.version}` : "Not started"}
            onClick={() => go(plan?.id ? `/care/plans/${plan.id}` : "/care/plans")}
          />
          <AppRow
            icon="document"
            tone="blue"
            title="Clinical record"
            subtitle="Notes, history and documents"
            onClick={() => go(`/care/records/${client.id}`)}
          />
          <AppRow
            icon="money"
            tone="violet"
            title="Funding and agreements"
            subtitle={client.funding}
            onClick={() => go(`/care/funding/${client.id}`)}
          />
          <AppRow
            icon="referral"
            tone="orange"
            title="Referral and services"
            subtitle={referral ? referral.reference : "All referrals"}
            onClick={() => go(referral ? `/care/referrals/${referral.id}` : "/care/referrals")}
          />
        </AppList>
      </AppSection>
    </div>
  );
}
