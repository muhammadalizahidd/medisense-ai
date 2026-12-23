import "server-only";
import { practiceId, workflowOnly } from "@/lib/admin-flow/live-visits";
import { dayFromIso, isoOfDay } from "@/lib/admin-flow/time";
import type { FlowState, Visit, VisitType } from "@/lib/admin-flow/types";
import type { Discipline } from "@/lib/live/catalogue";
import { atMinute, kindOf, type ScheduleVisit } from "@/lib/live/schedule-view";
import type { AppointmentPurpose, BookingStatus } from "@/lib/live/scheduling";
import type { WsVisit } from "@/lib/live/workspace";
import { loadFlow } from "./admin-flow";
import { serverLog } from "./log";
import type { TherapistDoc } from "./models";

/*
 * Visits that are only in the admin Calendar so far (starting data and times held for a family),
 * in the shapes the therapist's home and schedule already draw. Opening one makes its record.
 */

const PURPOSE: Record<VisitType, AppointmentPurpose> = {
  Assessment: "Initial Assessment",
  Session: "Treatment Session",
  Review: "Review",
  Discharge: "Discharge Visit",
  "Case conference": "Case Conference",
};

async function visitsOf(slug: string): Promise<{ state: FlowState; visits: Visit[] }> {
  try {
    const state = await loadFlow();
    return { state, visits: workflowOnly(state, slug) };
  } catch (error) {
    // The therapist's own appointments still show when the workflow can't be read.
    serverLog(`[visits] the Calendar couldn't be read: ${String(error)}`);
    return { state: { visits: [] } as unknown as FlowState, visits: [] };
  }
}

const at = (v: Visit, minutes = 0) =>
  new Date(atMinute(isoOfDay(v.d), v.start + minutes)).toISOString();
const discipline = (t: Pick<TherapistDoc, "discipline">): Discipline => t.discipline;

/** For the therapist's home. */
export async function calendarVisits(
  t: Pick<TherapistDoc, "slug" | "discipline" | "name">,
): Promise<WsVisit[]> {
  const { visits } = await visitsOf(t.slug);
  return visits
    .filter((v) => v.d >= -7)
    .map((v) => ({
      id: practiceId(v.id),
      clientId: practiceId(v.id),
      start: at(v),
      end: at(v, v.length),
      status: v.status === "done" ? "completed" : v.status === "held" ? "tentative" : "booked",
      discipline: discipline(t),
      clientName: v.patient,
      therapistName: t.name,
      series: null,
      cancellation: null,
      note: null,
      checkIn: null,
      checkOut: null,
      session: null,
      aborted: null,
      invoiced: false,
      modality: v.place === "Telehealth" ? "Telehealth" : "In person",
      confirmedByPatient: at(v),
      feedback: null,
      ref: v.ref,
      purpose: PURPOSE[v.type],
      mode: v.place,
      location: v.place === "Telehealth" ? "Video consultation" : (v.suburb ?? v.place),
      travelMinutes: v.travel?.min ?? null,
      readiness: v.place === "Telehealth" ? "Not Applicable" : "Ready",
      consent: "Not Applicable",
      blockers: [],
      safetyFlag: false,
      site: null,
      recordingConsent: null,
      conflictWith: [],
      needId: null,
      scenario: null,
      program: v.program ?? "Other",
      suburb: v.suburb ?? "",
      precaution: null,
      changeRequest: v.changeRequested ? "Change requested" : null,
    }));
}

/** For the therapist's schedule, between two days (YYYY-MM-DD, inclusive). */
export async function calendarEvents(
  t: TherapistDoc,
  from: string,
  to: string,
): Promise<ScheduleVisit[]> {
  const { visits } = await visitsOf(t.slug);
  const [first, last] = [dayFromIso(from), dayFromIso(to)];
  return visits
    .filter((v) => v.d >= first && v.d <= last)
    .map((v) => {
      const status: BookingStatus =
        v.status === "done"
          ? "Completed"
          : v.status === "held"
            ? "Held"
            : v.startedMin !== undefined
              ? "In Progress"
              : "Confirmed";
      const purpose = PURPOSE[v.type];
      return {
        id: practiceId(v.id),
        program: v.program,
        ref: v.ref,
        start: at(v),
        end: at(v, v.length),
        status,
        rawStatus: v.status === "done" ? "completed" : v.status === "held" ? "tentative" : "booked",
        confirmation: v.changeRequested ? "Change requested" : "Confirmed by participant",
        purpose,
        clientId: practiceId(v.id),
        patient: v.patient,
        therapistId: t._id.toHexString(),
        therapist: t.name,
        discipline: t.discipline,
        support: v.service ?? t.discipline,
        location: v.place,
        modality: v.place === "Telehealth" ? "Telehealth" : "In person",
        series: null,
        travelMinutes: v.travel?.min ?? null,
        suburb: v.suburb ?? "",
        note: v.status === "done" ? "signed" : null,
        flags: [],
        booking: {
          reason: null,
          visitPurpose: null,
          setting: null,
          intakePending: [],
          referral: null,
          held: v.status === "held",
          consent: null,
          needs: [],
          previous: null,
        },
        site: null,
        history: [],
        reminders: [],
        noShow: null,
        changeRequests: [],
        kind: kindOf(purpose),
        setting: v.place,
        readiness: v.changeRequested
          ? [{ id: "change", label: "Change requested" }]
          : [{ id: "ready", label: v.status === "held" ? "Held for the family" : "Ready" }],
        movedFrom: null,
        done: v.status === "done",
      } satisfies ScheduleVisit;
    });
}
