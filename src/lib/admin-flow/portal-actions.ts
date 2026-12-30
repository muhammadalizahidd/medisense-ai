import {
  audit,
  FlowError,
  notify,
  optStr,
  str,
  uid,
  type Actor,
  type FlowAction,
} from "./action-kit";
import { firstName, patientOf, therapistOf } from "./derive";
import { addBusinessDays, clock, dayShort, nowMin } from "./time";
import {
  DISCIPLINES,
  PLACES,
  SERVICE_NAME,
  type AppRequest,
  type BookingRequest,
  type ChangeRequest,
  type FlowState,
  type Patient,
  type Visit,
} from "./types";

/*
 * What patients and families send from the portal: visits they would like, and changes to their
 * details. Each one waits for admin, and the answer, with its reason, goes back to them.
 */

const WEBSITE_ACTOR: Actor = { name: "Website form", role: "admin" };

export const openBookings = (s: FlowState) =>
  (s.bookingRequests ?? []).filter((b) => b.status === "new");

export const BOOKING_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] as const;
export const BOOKING_TIMES = ["Any time", "Morning", "Afternoon"] as const;

/** "Monday or Tuesday · Morning", or "Any weekday · Any time". */
export const bookingWhen = (b: Pick<BookingRequest, "days" | "time">) =>
  `${b.days.length ? b.days.join(" or ") : "Any weekday"} · ${b.time}`;

/** Frees the times held while a family was choosing. */
export function releaseHeld(s: FlowState, c: ChangeRequest) {
  s.visits = s.visits.filter(
    (v) =>
      !(
        v.status === "held" &&
        v.patientId === c.patientId &&
        v.patient === c.patient &&
        (!v.forChange || v.forChange === c.id)
      ),
  );
}

/** A visit that is off needs no answer to a request about it. */
export function closeChangesFor(s: FlowState, visitId: string) {
  for (const c of s.changes) {
    if (c.visitId !== visitId || (c.status !== "new" && c.status !== "waiting")) continue;
    releaseHeld(s, c);
    c.status = "done";
    c.doneD = 0;
    c.outcome = "The visit was cancelled";
  }
}

/**
 * The workflow's record of a patient who already has a live one, made the first time it is needed.
 * It is matched by record id or by a visit both sides already share, never by name.
 */
export function linkLivePatient(
  s: FlowState,
  person: Omit<Patient, "id"> & { liveClientId: string },
  appointmentIds: string[],
): Patient {
  const theirs = s.visits.filter((v) => v.liveId && appointmentIds.includes(v.liveId));
  let patient = s.patients.find((p) => p.liveClientId === person.liveClientId);
  if (!patient) {
    const shared = s.patients.find(
      (p) => !p.liveClientId && theirs.some((v) => v.patientId === p.id),
    );
    if (shared) {
      shared.liveClientId = person.liveClientId;
      patient = shared;
    } else {
      patient = { id: `pt-${person.liveClientId}`, ...person };
      s.patients.push(patient);
    }
  }
  for (const v of theirs) v.patientId ??= patient.id;
  return patient;
}

function booking(s: FlowState, a: FlowAction) {
  const b = (s.bookingRequests ?? []).find((x) => x.id === str(a, "id"));
  if (!b) throw new FlowError("Request not found");
  if (b.status !== "new") throw new FlowError("This request has already been answered");
  return b;
}

/** Marks a request as booked when a visit is booked from it. */
export function bookedFrom(s: FlowState, id: string, visit: Visit, times: number) {
  const b = (s.bookingRequests ?? []).find((x) => x.id === id);
  if (!b) throw new FlowError("Request not found");
  if (b.status !== "new") throw new FlowError("This request has already been answered");
  if (b.patientId !== visit.patientId) throw new FlowError("This request is for another patient");
  b.status = "booked";
  b.visitId = visit.id;
  b.outcome = `${dayShort(visit.d)} ${clock(visit.start)} with ${therapistOf(s, visit.therapistId)?.name ?? "your therapist"}${times > 1 ? `, and ${times - 1} more` : ""}`;
}

const FIELD_LABEL = { phone: "Mobile", email: "Email", address: "Address" } as const;

/** Runs a portal action, or returns null when the action isn't one of these. */
export function applyPortalAction(s: FlowState, a: FlowAction, actor: Actor): string | null {
  switch (a.type) {
    case "booking.create": {
      const pt = patientOf(s, str(a, "patientId"));
      if (!pt) throw new FlowError("Patient not found");
      const discipline = DISCIPLINES.find((x) => x === a.discipline);
      const place = PLACES.find((x) => x === a.place);
      const time = BOOKING_TIMES.find((x) => x === a.time);
      if (!discipline) throw new FlowError("Choose a service");
      if (!place) throw new FlowError("Choose where the visit should be");
      if (!time) throw new FlowError("Choose a time of day");
      const days = BOOKING_DAYS.filter((x) => Array.isArray(a.days) && a.days.includes(x));
      if (openBookings(s).some((b) => b.patientId === pt.id && b.discipline === discipline))
        throw new FlowError(
          `A request for ${SERVICE_NAME[discipline]} is already with us. We'll answer that one first.`,
        );
      const b: BookingRequest = {
        id: uid("BR"),
        patientId: pt.id,
        patient: pt.name,
        program: pt.program,
        discipline,
        therapistId: optStr(a, "therapistId") ?? null,
        place,
        days,
        time,
        note: (optStr(a, "note") ?? "").trim().slice(0, 400),
        from: {
          name: actor.name,
          relation: actor.name === pt.name ? "patient" : "family",
        },
        receivedD: 0,
        receivedMin: nowMin(),
        status: "new",
      };
      s.bookingRequests = [b, ...(s.bookingRequests ?? [])];
      notify(s, "admin", "New visit asked for", `${pt.name}: ${SERVICE_NAME[discipline]}`);
      audit(
        s,
        actor,
        "Asked for a visit",
        "available",
        SERVICE_NAME[discipline],
        pt.name,
        bookingWhen(b),
      );
      return "Request sent. It isn't booked yet: we'll answer within 1 business day.";
    }
    case "booking.withdraw": {
      const b = booking(s, a);
      if (b.patientId !== a.patientId) throw new FlowError("Not allowed");
      b.status = "withdrawn";
      return "Request withdrawn.";
    }
    case "booking.decline": {
      if (actor.role !== "admin") throw new FlowError("Only the Medisense team can answer this");
      const b = booking(s, a);
      const reason = str(a, "reason").trim();
      if (!reason) throw new FlowError("Give the reason the family will see");
      b.status = "declined";
      b.outcome = reason;
      notify(
        s,
        b.patientId,
        "We couldn't book this visit",
        `${SERVICE_NAME[b.discipline]}: ${reason}`,
      );
      audit(s, actor, "Visit request declined", "over", b.id, b.patient, reason);
      s.doneToday += 1;
      return "Declined. The family sees the reason.";
    }

    /* A family that can't make any of the offered times. */
    case "change.none": {
      const c = s.changes.find((x) => x.id === str(a, "id"));
      if (!c) throw new FlowError("Request not found");
      if (c.status !== "waiting") throw new FlowError("This request has already been answered");
      releaseHeld(s, c);
      c.status = "new";
      c.offered = undefined;
      const words = (optStr(a, "words") ?? "").trim().slice(0, 300);
      c.words = `None of the offered times suit.${words ? ` ${words}` : ""}`;
      c.asked = words || "Other times";
      c.receivedD = 0;
      c.receivedMin = nowMin();
      notify(s, "admin", "None of the times suit", `${c.patient}: ${c.asked}`);
      return "Thanks. We'll look for other times.";
    }

    /* Changes to a patient's details. */
    case "app.create": {
      const pt = patientOf(s, str(a, "patientId"));
      if (!pt) throw new FlowError("Patient not found");
      const kind = str(a, "kind");
      if (kind !== "health" && kind !== "contact" && kind !== "address")
        throw new FlowError("Choose what changed");
      const field = kind === "contact" ? (a.field === "email" ? "email" : "phone") : undefined;
      const words = str(a, "words").trim();
      if (!words) throw new FlowError("Write what changed");
      const open = s.appRequests.find(
        (r) =>
          r.patientId === pt.id &&
          r.kind === kind &&
          r.field === field &&
          (r.status === "new" || r.status === "asked"),
      );
      if (open && kind !== "health")
        throw new FlowError("A change to this is already being checked. We'll answer it first.");
      const part = (k: string) => (optStr(a, k) ?? "").trim();
      const now =
        optStr(a, "current") ??
        (kind === "address"
          ? pt.address
          : field === "email"
            ? (pt.contact.email ?? "")
            : kind === "contact"
              ? pt.contact.phone
              : "");
      const request: AppRequest = {
        id: uid("AR"),
        patientId: pt.id,
        patient: pt.name,
        program: pt.program,
        discipline: pt.discipline,
        therapistId: pt.therapistId ?? "",
        kind,
        field,
        address:
          kind === "address"
            ? { street: part("street"), suburb: part("suburb"), postcode: part("postcode") }
            : undefined,
        summary: (kind === "contact" ? `${FIELD_LABEL[field ?? "phone"]}: ${words}` : words).slice(
          0,
          50,
        ),
        from: {
          name: actor.name,
          relation: actor.name === pt.name ? "patient" : pt.contact.relation,
        },
        receivedD: 0,
        receivedMin: nowMin(),
        words,
        now: {
          label:
            kind === "health"
              ? "On file"
              : `${FIELD_LABEL[kind === "address" ? "address" : (field ?? "phone")]} on file`,
          value: now || "None recorded",
        },
        after: words,
        goes:
          kind === "health"
            ? [
                {
                  icon: "file",
                  text: `Added to ${firstName(pt.name)}'s health and safety details, marked reported by family`,
                },
                { icon: "bell", text: "The therapist must read it before the next visit" },
                { icon: "lock", text: "The therapist decides if anything changes clinically" },
              ]
            : [{ icon: "file", text: "Updated on the patient's record and everywhere it's used" }],
        status: "new",
      };
      s.appRequests.unshift(request);
      return "Sent. Nothing changes until our team has checked it.";
    }
    case "app.reply": {
      const r = s.appRequests.find((x) => x.id === str(a, "id"));
      if (!r || r.patientId !== a.patientId) throw new FlowError("Request not found");
      if (r.status !== "asked") throw new FlowError("There's nothing waiting for an answer");
      const text = str(a, "text").trim().slice(0, 600);
      if (!text) throw new FlowError("Write an answer");
      r.reply = text;
      r.status = "new";
      notify(s, "admin", "Answer from the family", `${r.patient}: ${text.slice(0, 80)}`);
      return "Answer sent.";
    }
    case "app.decide": {
      const r = s.appRequests.find((x) => x.id === str(a, "id"));
      if (!r) throw new FlowError("Not found");
      if (r.status !== "new" && r.status !== "asked")
        throw new FlowError("This request has already been answered");
      const decision = str(a, "decision");
      const reason = (optStr(a, "reason") ?? "").trim();
      const pt = patientOf(s, r.patientId);
      if (decision === "decline") {
        if (!reason) throw new FlowError("A reason is required");
        r.status = "declined";
        r.reason = reason;
      } else if (decision === "ask") {
        r.status = "asked";
        r.question = reason || "Can you tell us more?";
        r.reply = undefined;
        if (r.patientId) notify(s, r.patientId, "Question from Medisense", r.question);
        return `Asked ${firstName(r.from.name)}`;
      } else {
        r.status = "approved";
        if (pt && r.kind === "health") {
          pt.healthInfo = [...(pt.healthInfo ?? []), { text: r.after, d: 0, read: false }];
          if (r.therapistId) notify(s, r.therapistId, "New health info", `${pt.name}: ${r.after}`);
        }
        if (pt && r.kind === "address") {
          pt.address = r.after;
          if (r.address?.suburb) pt.suburb = r.address.suburb;
          if (r.address?.postcode) pt.postcode = r.address.postcode;
        }
        if (pt && r.kind === "contact")
          pt.contact =
            r.field === "email"
              ? { ...pt.contact, email: r.after }
              : { ...pt.contact, phone: r.after };
      }
      if (r.patientId)
        notify(
          s,
          r.patientId,
          decision === "decline" ? "We couldn't make this change" : "Change approved",
          decision === "decline" ? `${r.summary}. ${reason}` : r.summary,
        );
      s.doneToday += 1;
      return decision === "decline"
        ? "Declined. The family is told why."
        : r.kind === "health"
          ? `Approved and sent to ${firstName(therapistOf(s, r.therapistId)?.name ?? "the therapist")}`
          : "Approved. The record is updated.";
    }
    default:
      return null;
  }
}

/** Someone asked for a call from the guest page. It has no owner until an admin takes it. */
export function requestCallback(
  s: FlowState,
  ask: { name: string; phone: string; topic: string; time: string },
) {
  const title = `Phone ${ask.name} on ${ask.phone} about: ${ask.topic.toLowerCase()} (${ask.time.toLowerCase()})`;
  // Sending the form twice is one call to make.
  if (s.tasks.some((t) => !t.done && t.source === "Guest page" && t.title === title)) return;
  s.tasks.unshift({
    id: uid("T"),
    title,
    owner: null,
    dueD: addBusinessDays(0, 1),
    done: false,
    source: "Guest page",
  });
  audit(s, WEBSITE_ACTOR, "Asked for a call", "available", "Guest page", ask.name, ask.topic);
}
