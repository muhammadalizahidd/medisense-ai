"use client";

import { CalendarPlus, ClipboardList, UserRound } from "lucide-react";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { AssessDto } from "@/lib/live/assess";
import { AddPatientForm } from "../intake/add-patient-form";

/**
 * Shown once the assessment is signed. Nothing here happens by itself: each button opens the
 * place where a person does the next thing, already pointed at this patient.
 */
export function WhatNext({ a, therapist }: { a: AssessDto; therapist: boolean }) {
  const [booking, setBooking] = useState(false);
  if (!a.signed) return null;
  const patient = therapist ? `/therapist/patients/${a.clientId}` : `/care/${a.clientId}`;
  const treatment = a.outcome === "Treatment recommendation";
  return (
    <section className="rounded-card border border-accent bg-accent-tint px-5 py-4">
      <h3 className="text-section text-ink-900">What next</h3>
      <p className="mt-1 text-small text-ink-700">
        {treatment
          ? "The assessment recommends treatment, and a draft plan was started from it. Add the goals and activate it."
          : `The outcome was ${a.outcome ? a.outcome.toLowerCase() : "recorded"}. Choose what comes next, or go back to the patient.`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <ButtonLink variant={treatment ? "primary" : "secondary"} href={`${patient}?tab=plans`}>
          <ClipboardList className="size-4" aria-hidden="true" />
          {treatment ? "Open the treatment plan" : "Create a treatment plan"}
        </ButtonLink>
        <Button onClick={() => setBooking(true)}>
          <CalendarPlus className="size-4" aria-hidden="true" /> Book a follow-up
        </Button>
        <ButtonLink variant="ghost" href={patient}>
          <UserRound className="size-4" aria-hidden="true" /> Back to the patient
        </ButtonLink>
      </div>
      {booking && (
        <Sheet
          title="Book a follow-up"
          description="Booked for this patient and discipline. Nothing is booked until you confirm."
          onClose={() => setBooking(false)}
          size="lg"
          fluid
        >
          <AddPatientForm
            mode="book"
            scope={therapist ? "therapist" : "admin"}
            patient={{ id: a.clientId, name: a.participant, mrn: a.participantId || null }}
            prefill={{
              discipline: a.discipline,
              visitPurpose: "follow-up",
              reason: a.outcomeNote,
            }}
            onDone={() => setBooking(false)}
          />
        </Sheet>
      )}
    </section>
  );
}
