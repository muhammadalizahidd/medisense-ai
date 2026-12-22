import { suggestSlots, bookingChecks, firstName, patientOf, therapistOf } from "./derive";
import { addBusinessDays, clock, dayShort, isShortNotice, isWorkday, must, NOW_MIN } from "./time";
import {
  CLINICAL_LEAD,
  ME,
  type AuditEvent,
  type ChangeKind,
  type Discipline,
  type FlowState,
  type Place,
  type Program,
  type Referral,
  type Visit,
  type VisitType,
} from "./types";

/** Who acts: the signed-in person's name and role in the workflow. */
export type Actor = {
  name: string;
  role: "admin" | "therapist" | "family" | "lead";
  therapistId?: string;
};

export type FlowAction = { type: string } & Record<string, unknown>;

export class FlowError extends Error {}

const str = (a: FlowAction, k: string) => {
  const v = a[k];
  if (typeof v !== "string") throw new FlowError(`Missing ${k}`);
  return v;
};
const optStr = (a: FlowAction, k: string) =>
  typeof a[k] === "string" ? (a[k] as string) : undefined;
const num = (a: FlowAction, k: string) => {
  const v = a[k];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new FlowError(`Missing ${k}`);
  return v;
};
const bool = (a: FlowAction, k: string) => a[k] === true;

let counter = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}`;

function audit(
  s: FlowState,
  actor: Actor,
  action: string,
  tone: AuditEvent["tone"],
  record: string,
  patient: string,
  details: string,
) {
  s.audit.unshift({
    id: uid("AU"),
    d: 0,
    min: NOW_MIN,
    who: actor.name,
    role:
      actor.role === "admin"
        ? "Admin"
        : actor.role === "family"
          ? "Family · app"
          : actor.role === "lead"
            ? "Clinical lead"
            : (therapistOf(s, actor.therapistId)?.discipline ?? "Therapist"),
    action,
    tone,
    record,
    patient,
    details,
  });
}

function notify(s: FlowState, to: string, title: string, body: string) {
  s.notices.unshift({ id: uid("N"), to, title, body, d: 0, min: NOW_MIN });
}

function task(s: FlowState, title: string, owner: string, dueD: number, source: string) {
  s.tasks.unshift({ id: uid("T"), title, owner, dueD, done: false, source });
}

const refOf = (s: FlowState, id: string) => {
  const r = s.referrals.find((x) => x.id === id);
  if (!r) throw new FlowError("Referral not found");
  return r;
};
const visitOf = (s: FlowState, id: string) => {
  const v = s.visits.find((x) => x.id === id);
  if (!v) throw new FlowError("Visit not found");
  return v;
};

let nextRef = 1003000;
function newVisit(s: FlowState, v: Omit<Visit, "id" | "ref">): Visit {
  nextRef = Math.max(nextRef, ...s.visits.map((x) => Number(x.ref.slice(4)) || 0)) + 1;
  const visit = { id: `v${nextRef}`, ref: `APT-${nextRef}`, ...v };
  s.visits.push(visit);
  return visit;
}

const fullName = (r: Referral) => `${r.first} ${r.last}`;

/** Applies one action and returns the toast message. Throws FlowError for a blocked action. */
/** A therapist may act only on their own offers, visits and close-offs. */
function mine(actor: Actor, therapistId: string | undefined) {
  if (actor.role === "therapist" && therapistId !== actor.therapistId)
    throw new FlowError("This isn't yours");
}

export function applyAction(s: FlowState, a: FlowAction, actor: Actor): string {
  switch (a.type) {
    /* Referrals. */
    case "referral.assign": {
      const r = refOf(s, str(a, "id"));
      r.owner = optStr(a, "owner") ?? actor.name;
      r.activity.push({ text: `Owner set to ${r.owner}`, d: 0, min: NOW_MIN });
      s.doneToday += 1;
      return `${fullName(r)} is now owned by ${r.owner}`;
    }
    case "referral.chase": {
      const r = refOf(s, str(a, "id"));
      const who = r.program === "Workers Comp" ? "insurer" : "GP";
      r.activity.push({ text: `Chased the ${who} for the missing item`, d: 0, min: NOW_MIN });
      r.waitNote = `chased today ${clock(NOW_MIN)}`;
      return `The ${who} was asked again`;
    }
    case "referral.duplicate": {
      const r = refOf(s, str(a, "id"));
      r.pills = r.pills.map((p) =>
        p.label === "Possible duplicate" ? { label: "Not a duplicate", tone: "healthy" } : p,
      );
      r.checks = r.checks.map((c) => (c.label.includes("duplicate") ? { ...c, ok: true } : c));
      r.activity.push({
        text: `Duplicate checked by ${actor.name}: not the same person`,
        d: 0,
        min: NOW_MIN,
      });
      return "Checked: not a duplicate";
    }
    case "referral.askInfo": {
      const r = refOf(s, str(a, "id"));
      r.stage = "needs-info";
      r.waitNote = `asked today ${clock(NOW_MIN)}`;
      r.activity.push({ text: `Asked for more info: ${str(a, "text")}`, d: 0, min: NOW_MIN });
      return `Moved to Needs info. ${r.referrer.name} was asked.`;
    }
    case "referral.decline": {
      const r = refOf(s, str(a, "id"));
      const reason = str(a, "reason");
      if (!reason.trim()) throw new FlowError("A reason is required");
      r.stage = "declined";
      r.declineReason = reason;
      r.pills = [{ label: reason, tone: "neutral" }];
      r.activity.push({ text: `Declined by ${actor.name}: ${reason}`, d: 0, min: NOW_MIN });
      s.doneToday += 1;
      return `${fullName(r)} declined. The referrer is told.`;
    }
    case "referral.decide": {
      const r = refOf(s, str(a, "id"));
      const decisions = a.decisions;
      if (!Array.isArray(decisions)) throw new FlowError("Choose a decision for each service");
      for (const item of decisions as Record<string, unknown>[]) {
        const svc = r.services.find((x) => x.discipline === item.discipline);
        if (!svc) continue;
        const decision = item.decision;
        if (decision !== "accept" && decision !== "waitlist" && decision !== "decline") {
          throw new FlowError(`Choose a decision for ${svc.discipline}`);
        }
        if (decision === "waitlist" && (!item.reason || typeof item.reviewD !== "number")) {
          throw new FlowError("A waitlist needs a reason and a review date");
        }
        if (decision === "decline" && !item.reason) throw new FlowError("A decline needs a reason");
        svc.decision = decision;
        svc.reason = typeof item.reason === "string" ? item.reason : undefined;
        svc.reviewD = typeof item.reviewD === "number" ? item.reviewD : undefined;
        if (decision === "waitlist" && svc.reviewD !== undefined) {
          task(
            s,
            `Review ${fullName(r)}'s ${svc.discipline} waitlist`,
            r.owner ?? ME,
            svc.reviewD,
            r.id,
          );
        }
      }
      const accepted = r.services.filter((x) => x.decision === "accept");
      if (accepted.length) {
        r.stage = "ready";
        r.acceptedD = 0;
        r.acceptedMin = NOW_MIN;
        const id = `${r.first}-${r.last}`.toLowerCase();
        r.patientId = id;
        if (!s.patients.some((x) => x.id === id)) {
          s.patients.push({
            id,
            name: fullName(r),
            age: r.age,
            suburb: r.suburb,
            address: r.address,
            postcode: r.postcode,
            program: r.program,
            discipline: must(accepted[0], "accepted service").discipline,
            therapistId: null,
            contact: r.bookingContact,
            diagnosis: r.diagnosis,
            status: "needs-therapist",
            referralId: r.id,
            consentSigned: r.checks.some(
              (c) => c.label.toLowerCase().includes("consent") && c.ok === true,
            ),
            agreementSigned: false,
            safety: r.behaviours
              ? `Behaviours of concern · ${r.present ? "parent present" : ""}`
              : undefined,
          });
        }
      } else if (r.services.some((x) => x.decision === "waitlist")) {
        r.stage = "waitlisted";
      } else {
        r.stage = "declined";
        r.declineReason = r.services[0]?.reason ?? "Declined";
      }
      r.activity.push({
        text: `Decision by ${actor.name}: ${r.services.map((x) => `${x.discipline} ${x.decision}`).join(", ")}`,
        d: 0,
        min: NOW_MIN,
      });
      if (bool(a, "send")) {
        r.activity.push({
          text: `Text to ${r.bookingContact.name} · email copy to ${r.referrer.name}`,
          d: 0,
          min: NOW_MIN,
        });
      }
      audit(
        s,
        actor,
        "Decided",
        "healthy",
        `Referral ${r.id}`,
        fullName(r),
        r.services.map((x) => `${x.discipline} ${x.decision}`).join(" · "),
      );
      s.doneToday += 1;
      return accepted.length
        ? `${r.first} is now a patient and ready to match`
        : `Decision saved for ${fullName(r)}`;
    }
    case "referral.add": {
      const form = a.form as Record<string, unknown> | undefined;
      if (!form) throw new FlowError("The form is empty");
      const first = String(form.first ?? "").trim();
      const last = String(form.last ?? "").trim();
      if (!first || !last) throw new FlowError("Add the participant's first and last name");
      const missing = Array.isArray(form.missing) ? (form.missing as string[]) : [];
      const services = Array.isArray(form.services)
        ? (form.services as Record<string, string>[])
        : [];
      const top = Math.max(142, ...s.referrals.map((r) => Number(r.id.slice(4)) || 0));
      const id = `REF-${String(top + 1).padStart(4, "0")}`;
      const draft = bool(a, "draft");
      const behaviours =
        typeof form.behaviours === "string" && form.behaviours ? form.behaviours : null;
      const r: Referral = {
        id,
        first,
        last,
        age: Number(form.age ?? 0),
        dob: String(form.dob ?? ""),
        suburb: String(form.suburb ?? ""),
        address: `${String(form.street ?? "")}, ${String(form.suburb ?? "")} ${String(form.postcode ?? "")}`,
        postcode: String(form.postcode ?? ""),
        program: (form.program as Program) ?? "NDIS",
        channel: (form.channel as Referral["channel"]) ?? "Phone call",
        cameBy: `${String(form.referrerType ?? "")} · ${String(form.referrerName ?? "")}`,
        referrer: {
          type: String(form.referrerType ?? ""),
          name: String(form.referrerName ?? ""),
          org: String(form.org ?? ""),
          email: String(form.referrerEmail ?? ""),
          phone: String(form.referrerPhone ?? ""),
        },
        liveId: optStr(a, "liveId"),
        receivedD: typeof a.receivedD === "number" ? a.receivedD : 0,
        receivedMin: typeof a.receivedMin === "number" ? a.receivedMin : NOW_MIN,
        stage: missing.length ? "needs-info" : "needs-review",
        // A website referral arrives with no owner; the inbox flags it until someone takes it.
        owner: form.owner === null || form.owner === "" ? null : String(form.owner ?? ME),
        checks: (Array.isArray(form.checks)
          ? (form.checks as { label: string; ok: boolean }[])
          : []
        ).map((c) => ({ label: c.label, ok: c.ok ? true : "pending" })),
        pills: missing.length
          ? missing.slice(0, 2).map((m) => ({ label: m, tone: "watch" as const }))
          : [{ label: "All checks passed", tone: "healthy" as const }],
        diagnosis: String(form.diagnosis ?? ""),
        services: services.map((x) => ({
          discipline: x.discipline as Discipline,
          freq: x.freq ?? "Fortnightly",
          places: String(form.places ?? "Home"),
          urgency: String(form.urgency ?? "Routine"),
        })),
        visitsAt: String(form.places ?? "Home"),
        signatory: `${String(form.signName ?? "")} · ${String(form.signRole ?? "")}`,
        booksVisits: `${firstName(String(form.bookName ?? ""))} · ${String(form.bookBy ?? "text")}`,
        bookingContact: {
          name: String(form.bookName ?? ""),
          relation: String(form.signRole ?? "contact"),
          phone: String(form.bookPhone ?? ""),
          method: "text",
          best: String(form.bookBest ?? ""),
        },
        behaviours,
        risk: typeof form.risk === "string" && form.risk ? form.risk : null,
        present: typeof form.present === "string" && form.present ? form.present : null,
        goals: String(form.goals ?? ""),
        comments: String(form.comments ?? ""),
        activity: [
          {
            text: `${draft ? "Draft saved" : "Referral saved"} by ${actor.name} · ${String(form.channel ?? "")}`,
            d: 0,
            min: NOW_MIN,
          },
          ...(draft
            ? []
            : [
                {
                  text: `Consent link texted to ${String(form.signName ?? "the signatory")}`,
                  d: 0,
                  min: NOW_MIN,
                },
              ]),
        ],
        documents: [],
      };
      const editId = optStr(a, "editId");
      const existing = editId ? s.referrals.find((x) => x.id === editId) : undefined;
      if (existing) {
        const keep = {
          id: existing.id,
          receivedD: existing.receivedD,
          receivedMin: existing.receivedMin,
          owner: r.owner,
          clinicalCheck: existing.clinicalCheck,
          documents: existing.documents,
          patientId: existing.patientId,
          offer: existing.offer,
        };
        const stage =
          existing.stage === "needs-review" || existing.stage === "needs-info"
            ? r.stage
            : existing.stage;
        Object.assign(existing, r, keep, {
          stage,
          activity: [
            ...existing.activity,
            { text: `Referral edited by ${actor.name}`, d: 0, min: NOW_MIN },
          ],
        });
        return `Changes saved to ${first} ${last}'s referral`;
      }
      s.referrals.unshift(r);
      return draft
        ? `Draft saved for ${first} ${last}`
        : `Saved to ${missing.length ? "Needs info" : "Needs review"}. Consent link texted.`;
    }
    case "system.liveReferral": {
      // The referrer acted on their tracking link: an answer moves Needs info on, a withdrawal closes it.
      const r = s.referrals.find((x) => x.liveId === str(a, "liveId"));
      if (!r) return "Not in the inbox";
      const event = str(a, "event");
      if (event === "answered") {
        r.activity.push({
          text: `Referrer answered: ${optStr(a, "text") ?? "documents sent"}`,
          d: 0,
          min: NOW_MIN,
        });
        if (r.stage === "needs-info") {
          r.stage = "needs-review";
          r.activity.push({ text: "Moved to Needs review automatically", d: 0, min: NOW_MIN });
        }
        return "Answer recorded";
      }
      if (event === "withdrawn") {
        r.stage = "declined";
        r.activity.push({ text: "Withdrawn by the referrer", d: 0, min: NOW_MIN });
        return "Withdrawn";
      }
      throw new FlowError("Unknown referral event");
    }
    case "referral.offer": {
      const r = refOf(s, str(a, "id"));
      const therapistId = str(a, "therapistId");
      const t = therapistOf(s, therapistId);
      if (!t) throw new FlowError("Choose a therapist");
      const times = (a.times as { d: number; start: number }[]) ?? [];
      const chosen = typeof a.chosen === "number" ? a.chosen : 0;
      if (!times[chosen]) throw new FlowError("Choose a first-visit time");
      const answerByD = addBusinessDays(0, 1);
      r.offer = {
        therapistId,
        times,
        chosen,
        note: optStr(a, "note") ?? "",
        sentD: 0,
        sentMin: NOW_MIN,
        answerByD,
        answerByMin: NOW_MIN - 5,
        status: "waiting",
      };
      r.stage = "matched";
      const slot = must(times[chosen], "offer time");
      const visit = newVisit(s, {
        patient: fullName(r),
        patientId: r.patientId,
        program: r.program,
        therapistId,
        d: slot.d,
        start: slot.start,
        length: 90,
        type: "Assessment",
        place: "Home",
        suburb: r.suburb,
        status: "offer",
        closedOff: false,
        offerUntil: `${dayShort(answerByD)} ${clock(NOW_MIN - 5)}`,
      });
      r.offer.visitId = visit.id;
      const pt = patientOf(s, r.patientId);
      if (pt) pt.status = "offered";
      r.activity.push({ text: `Offer sent to ${t.name}`, d: 0, min: NOW_MIN });
      notify(
        s,
        therapistId,
        "New patient offer",
        `${fullName(r)}, ${r.age} · answer by ${dayShort(answerByD)} ${clock(NOW_MIN - 5)}`,
      );
      s.doneToday += 1;
      return `Offer sent to ${firstName(t.name)}, who has 1 business day to answer.`;
    }
    case "offer.accept": {
      const r = refOf(s, str(a, "id"));
      const o = r.offer;
      if (!o) throw new FlowError("No offer");
      mine(actor, o.therapistId);
      o.status = "accepted";
      const v = o.visitId ? s.visits.find((x) => x.id === o.visitId) : undefined;
      if (v) {
        v.status = "booked";
        v.offerUntil = undefined;
        v.bookedBy = actor.name;
        v.bookedD = 0;
        v.label = "Assessment · first visit";
      }
      const pt = patientOf(s, r.patientId);
      if (pt) {
        pt.therapistId = o.therapistId;
        pt.status = "active";
      }
      const t = therapistOf(s, o.therapistId);
      if (t) t.room = Math.max(0, t.room - 1);
      r.activity.push({
        text: `${t?.name ?? "Therapist"} accepted · first visit booked`,
        d: 0,
        min: NOW_MIN,
      });
      notify(
        s,
        "admin",
        "Offer accepted",
        `${t?.name} accepted ${fullName(r)} · ${v ? `${dayShort(v.d)} ${clock(v.start)}` : ""}`,
      );
      if (pt)
        notify(
          s,
          pt.id,
          "Your first visit is booked",
          `${t?.name} · ${v ? `${dayShort(v.d)} ${clock(v.start)}` : ""}`,
        );
      audit(
        s,
        actor,
        "Accepted offer",
        "healthy",
        `Referral ${r.id}`,
        fullName(r),
        v ? `First visit ${dayShort(v.d)} ${clock(v.start)}` : "",
      );
      return `${r.first} is booked and in My patients. ${r.bookingContact.name ? firstName(r.bookingContact.name) : "The family"} gets a text.`;
    }
    case "offer.decline": {
      const r = refOf(s, str(a, "id"));
      const reason = str(a, "reason");
      if (!reason.trim()) throw new FlowError("Give a reason");
      if (!r.offer) throw new FlowError("No offer");
      mine(actor, r.offer.therapistId);
      r.offer.status = "declined";
      r.offer.reply = reason;
      r.stage = "ready";
      s.visits = s.visits.filter((v) => v.id !== r.offer?.visitId);
      const pt = patientOf(s, r.patientId);
      if (pt) pt.status = "needs-therapist";
      r.activity.push({ text: `Offer declined: ${reason}. Back with admin.`, d: 0, min: NOW_MIN });
      notify(s, "admin", "Offer declined", `${fullName(r)}: ${reason}`);
      return "Declined. The offer went back to admin.";
    }
    case "offer.reply": {
      const r = refOf(s, str(a, "id"));
      if (!r.offer) throw new FlowError("No offer");
      mine(actor, r.offer.therapistId);
      const text = str(a, "text");
      r.offer.status = "suggested";
      r.offer.reply = text;
      r.activity.push({ text: `${actor.name}: ${text}`, d: 0, min: NOW_MIN });
      notify(s, "admin", `Reply on ${fullName(r)}'s offer`, text);
      return "Sent to admin";
    }

    /* Booking. */
    case "visit.book": {
      const patientId = str(a, "patientId");
      const pt = patientOf(s, patientId);
      if (!pt) throw new FlowError("Choose a patient");
      const input = {
        patientId,
        therapistId: str(a, "therapistId"),
        d: num(a, "d"),
        start: num(a, "start"),
        length: num(a, "length"),
        place: str(a, "place") as Place,
      };
      const failed = bookingChecks(s, input).filter((c) => !c.ok);
      if (failed.length) throw new FlowError(failed.map((c) => c.label).join(" · "));
      const repeats = Math.max(
        1,
        Math.min(Number(a.repeats ?? 1), pt.dva ? pt.dva.total - pt.dva.used : 12),
      );
      const step = Number(a.every ?? 7);
      const made: Visit[] = [];
      for (let i = 0; i < repeats; i += 1) {
        const n = pt.dva ? pt.dva.used + 1 : undefined;
        made.push(
          newVisit(s, {
            patient: pt.name,
            patientId,
            program: pt.program,
            therapistId: input.therapistId,
            d: input.d + i * step,
            start: input.start,
            length: input.length,
            type: str(a, "visitType") as VisitType,
            place: input.place,
            suburb: pt.suburb,
            status: "booked",
            closedOff: false,
            label: pt.dva && n ? `Session ${n} of ${pt.dva.total} · DVA` : undefined,
            bookedBy: actor.name,
            bookedD: 0,
            note: optStr(a, "note"),
          }),
        );
        if (pt.dva) pt.dva.used += 1;
      }
      const first = must(made[0], "booked visit");
      const t = therapistOf(s, input.therapistId);
      if (bool(a, "tellTherapist")) {
        notify(
          s,
          input.therapistId,
          "New visit booked",
          `${pt.name} · ${dayShort(first.d)} ${clock(first.start)}${optStr(a, "note") ? ` · ${optStr(a, "note")}` : ""}`,
        );
      }
      if (bool(a, "textFamily"))
        notify(
          s,
          patientId,
          "Visit booked",
          `${t?.name} · ${dayShort(first.d)} ${clock(first.start)}`,
        );
      const fromChange = optStr(a, "changeId");
      if (fromChange) {
        const c = s.changes.find((x) => x.id === fromChange);
        if (c) {
          c.status = "done";
          c.outcome = `Booked ${dayShort(first.d)} ${clock(first.start)}`;
        }
      }
      const fromMissed = optStr(a, "missedId");
      if (fromMissed) {
        const m = s.missed.find((x) => x.id === fromMissed);
        if (m) {
          m.status = "rebooked";
          m.outcome = `Rebooked ${dayShort(first.d)} ${clock(first.start)}`;
          s.month.rebookedWeek += 1;
        }
      }
      s.doneToday += 1;
      return `${pt.name} booked with ${t ? firstName(t.name) : "the therapist"}, ${dayShort(first.d)} ${clock(first.start)}${made.length > 1 ? ` (+${made.length - 1} more)` : ""}`;
    }
    case "visit.move": {
      const v = visitOf(s, str(a, "visitId"));
      const d = num(a, "d");
      const start = num(a, "start");
      const therapistId = optStr(a, "therapistId") ?? v.therapistId;
      const failed = bookingChecks(s, {
        patientId: v.patientId ?? "",
        therapistId,
        d,
        start,
        length: v.length,
        place: v.place,
        ignoreVisitId: v.id,
      }).filter((c) => !c.ok && !c.label.startsWith("Consent") && !c.label.includes("already has"));
      if (failed.length) throw new FlowError(failed.map((c) => c.label).join(" · "));
      const before = `${dayShort(v.d)} ${clock(v.start)}`;
      v.d = d;
      v.start = start;
      v.therapistId = therapistId;
      v.changeRequested = false;
      notify(
        s,
        therapistId,
        "Visit moved",
        `${v.patient} · ${before} → ${dayShort(d)} ${clock(start)}`,
      );
      if (v.patientId) notify(s, v.patientId, "Visit moved", `${dayShort(d)} ${clock(start)}`);
      const changeId = optStr(a, "changeId");
      const change = changeId ? s.changes.find((x) => x.id === changeId) : undefined;
      if (change) {
        change.status = "done";
        change.outcome = `Moved to ${dayShort(d)} ${clock(start)}`;
      }
      s.doneToday += 1;
      return `${v.patient} moved to ${dayShort(d)} ${clock(start)}`;
    }
    case "visit.changeTherapist": {
      const v = visitOf(s, str(a, "visitId"));
      const t = therapistOf(s, str(a, "therapistId"));
      if (!t) throw new FlowError("Choose a therapist");
      const old = v.therapistId;
      v.therapistId = t.id;
      notify(
        s,
        t.id,
        "Visit added to your day",
        `${v.patient} · ${dayShort(v.d)} ${clock(v.start)}`,
      );
      notify(
        s,
        old,
        "Visit moved to a colleague",
        `${v.patient} · ${dayShort(v.d)} ${clock(v.start)} · now with ${t.name}`,
      );
      return `${v.patient} is now with ${t.name}`;
    }
    case "visit.cancel": {
      const v = visitOf(s, str(a, "visitId"));
      const reason = str(a, "reason");
      v.status = "cancelled";
      v.closedOff = true;
      const pt = patientOf(s, v.patientId);
      const short = isShortNotice(0, NOW_MIN, v.d, v.start);
      const prior = s.missed.find((m) => m.patientId && m.patientId === v.patientId);
      s.missed.unshift({
        id: uid("MS"),
        patientId: v.patientId,
        patient: v.patient,
        program: v.program ?? "NDIS",
        discipline: pt?.discipline ?? "OT",
        therapistId: v.therapistId,
        contact: pt?.contact ?? { name: "Family", relation: "contact", phone: "", method: "call" },
        what: "cancelled",
        summary: `${dayShort(v.d)} ${clock(v.start)} ${v.type.toLowerCase()} · ${reason}${short ? ", short notice" : ""}`,
        streak: prior ? prior.streak + 1 : 1,
        shortNotice: short,
        next: {
          title: `Call ${pt ? firstName(pt.contact.name) : "the family"}`,
          sub: "Offer a new time",
        },
        whenD: 0,
        whenMin: NOW_MIN,
        status: "new",
        history: [
          {
            title: `${dayShort(v.d)} · ${clock(v.start)} · ${v.type}`,
            sub: `Cancelled today ${clock(NOW_MIN)} by ${actor.name} · ${reason}`,
          },
        ],
        todo: [
          {
            label: `${firstName(therapistOf(s, v.therapistId)?.name ?? "Therapist")} told · visit removed from the day`,
            done: true,
          },
          { label: "Call the family", done: false },
          { label: "Choose what happens next", done: false },
        ],
        suggestion: pt?.preferences
          ? `Family prefers ${pt.preferences}.`
          : "Offer the next free time with the same therapist.",
      });
      s.month.cancelled += 1;
      if (short) s.month.shortNotice += 1;
      notify(
        s,
        v.therapistId,
        "Visit cancelled",
        `${v.patient} · ${dayShort(v.d)} ${clock(v.start)}`,
      );
      return `Cancelled. It's in Cancelled and did not attend.`;
    }
    case "visit.resend": {
      const v = visitOf(s, str(a, "visitId"));
      return `Service agreement sent again to ${patientOf(s, v.patientId)?.contact.name ?? "the family"}`;
    }
    case "visit.message": {
      const v = visitOf(s, str(a, "visitId"));
      if (v.patientId) notify(s, v.patientId, "Message from Medisense", str(a, "text"));
      return "Message sent";
    }
    case "visit.closeOff": {
      const v = visitOf(s, str(a, "visitId"));
      if (actor.role === "admin") throw new FlowError("Only the therapist can close off a visit");
      mine(actor, v.therapistId);
      v.closedOff = true;
      const outcome = optStr(a, "outcome") ?? "attended";
      if (outcome === "dna") v.status = "dna";
      return "Closed off";
    }
    case "closeoff.done": {
      if (actor.role === "admin") throw new FlowError("Only the therapist can close off a visit");
      const id = str(a, "id");
      mine(actor, s.closeOff.find((c) => c.id === id)?.therapistId);
      s.closeOff = s.closeOff.filter((c) => c.id !== id);
      return "Closed off";
    }

    /* Change requests. */
    case "change.create": {
      const kind = str(a, "kind") as ChangeKind;
      const visitId = optStr(a, "visitId");
      const v = visitId ? s.visits.find((x) => x.id === visitId) : undefined;
      if (v) mine(actor, v.therapistId);
      const pt = patientOf(s, optStr(a, "patientId") ?? v?.patientId);
      const words = str(a, "words");
      const label: Record<ChangeKind, string> = {
        time: "Time change",
        telehealth: "To telehealth",
        location: "Change location",
        therapist: "Change therapist",
        cancel: "Cancel",
      };
      const t = therapistOf(s, v?.therapistId ?? pt?.therapistId);
      const id = uid("CR");
      s.changes.unshift({
        id,
        patientId: pt?.id,
        patient: pt?.name ?? v?.patient ?? "Patient",
        program: pt?.program ?? v?.program ?? "NDIS",
        discipline: pt?.discipline ?? t?.discipline ?? "OT",
        therapistId: t?.id ?? "sarah-thompson",
        kind,
        summary: label[kind],
        detail: v
          ? `${dayShort(v.d)} ${clock(v.start)} ${v.place.toLowerCase()} visit · ${words.slice(0, 40)}`
          : words.slice(0, 60),
        from: {
          name:
            optStr(a, "fromName") ?? (actor.role === "family" && pt ? pt.contact.name : actor.name),
          relation:
            optStr(a, "fromRelation") ??
            (actor.role === "therapist" ? "therapist" : (pt?.contact.relation ?? "family")),
          via: optStr(a, "via") ?? (actor.role === "therapist" ? "Therapist" : "Patient app"),
        },
        words,
        receivedD: 0,
        receivedMin: NOW_MIN,
        status: "new",
        visitId: v?.id,
        booked: v
          ? {
              d: v.d,
              start: v.start,
              type: v.type,
              place: v.place,
              suburb: v.suburb ?? pt?.suburb ?? "",
            }
          : { d: 1, start: 10 * 60, type: "Session", place: "Home", suburb: pt?.suburb ?? "" },
        asked: optStr(a, "asked") ?? words,
        options:
          kind === "cancel"
            ? []
            : suggestSlots(
                s,
                t?.id ?? "sarah-thompson",
                (v?.d ?? 0) + 1,
                v?.length ?? 60,
                v?.start ?? 15 * 60,
              ),
      });
      if (v) v.changeRequested = true;
      notify(s, "admin", "New change request", `${pt?.name ?? v?.patient}: ${label[kind]}`);
      if (pt)
        audit(
          s,
          actor,
          "Requested change",
          "available",
          v ? `Visit ${v.ref}` : "Booking",
          pt.name,
          words.slice(0, 60),
        );
      return "Sent to the Medisense team. You'll hear back within 1 business day.";
    }
    case "change.offer": {
      const c = s.changes.find((x) => x.id === str(a, "id"));
      if (!c) throw new FlowError("Request not found");
      const picks = (a.options as number[]) ?? [];
      if (!picks.length) throw new FlowError("Tick at least one time");
      c.status = "waiting";
      c.offered = picks;
      picks.forEach((i, n) => {
        const o = c.options[i];
        if (!o) return;
        newVisit(s, {
          patient: c.patient,
          patientId: c.patientId,
          program: c.program,
          therapistId: c.therapistId,
          d: o.d,
          start: o.start,
          length: 60,
          type: c.booked.type,
          place: c.booked.place,
          status: "held",
          closedOff: false,
          heldFor: `${firstName(c.patient)} · ${n + 1} of ${picks.length}`,
        });
      });
      if (c.patientId) {
        notify(
          s,
          c.patientId,
          "Pick a new time",
          picks
            .flatMap((i) => c.options[i] ?? [])
            .map((o) => `${dayShort(o.d)} ${clock(o.start)}`)
            .join(" or "),
        );
      }
      s.doneToday += 1;
      return `${picks.length} times offered to ${firstName(c.from.name)}. The visit moves when they pick.`;
    }
    case "change.book": {
      const c = s.changes.find((x) => x.id === str(a, "id"));
      if (!c) throw new FlowError("Request not found");
      const v0 =
        s.visits.find((x) => x.id === c.visitId) ??
        s.visits.find(
          (x) =>
            x.patientId &&
            x.patientId === c.patientId &&
            x.d === c.booked.d &&
            x.start === c.booked.start,
        );
      if (c.kind === "cancel") {
        // A confirmed cancellation leaves this list for Cancelled and did not attend.
        c.status = "done";
        c.outcome = "Cancellation confirmed";
        if (v0 && v0.status === "booked")
          applyAction(
            s,
            {
              type: "visit.cancel",
              visitId: v0.id,
              reason: c.words.slice(0, 60) || "Family cancelled",
            },
            actor,
          );
        return `${c.patient}'s visit is cancelled. It moved to Cancelled and did not attend.`;
      }
      const o = c.options[num(a, "option")];
      if (!o) throw new FlowError("Choose a time");
      const v = v0;
      s.visits = s.visits.filter(
        (x) => !(x.status === "held" && x.patientId === c.patientId && x.patient === c.patient),
      );
      if (v) {
        v.d = o.d;
        v.start = o.start;
        v.changeRequested = false;
        if (c.kind === "telehealth") v.place = "Telehealth";
        if (c.kind === "location") v.place = "Home";
        if (c.kind === "therapist") {
          const next = optStr(a, "therapistId");
          if (next && therapistOf(s, next)) v.therapistId = next;
        }
      }
      c.status = "done";
      c.outcome = `Moved to ${dayShort(o.d)} ${clock(o.start)}${v && c.kind === "therapist" ? ` with ${therapistOf(s, v.therapistId)?.name ?? ""}` : ""}`;
      notify(s, c.therapistId, "Visit changed", `${c.patient} · ${c.outcome}`);
      if (c.patientId) notify(s, c.patientId, "Your visit changed", c.outcome);
      s.doneToday += 1;
      return `${c.patient}: ${c.outcome}. ${firstName(therapistOf(s, c.therapistId)?.name ?? "The therapist")} is told.`;
    }
    case "change.pick": {
      const c = s.changes.find((x) => x.id === str(a, "id"));
      if (!c) throw new FlowError("Request not found");
      return applyAction(s, { type: "change.book", id: c.id, option: num(a, "option") }, actor);
    }
    case "change.decline": {
      const c = s.changes.find((x) => x.id === str(a, "id"));
      if (!c) throw new FlowError("Request not found");
      c.status = "declined";
      c.outcome = optStr(a, "reason") ?? "Declined";
      const v = s.visits.find((x) => x.id === c.visitId);
      if (v) v.changeRequested = false;
      if (c.patientId) notify(s, c.patientId, "Change request answered", c.outcome);
      s.doneToday += 1;
      return "Declined. The family is told.";
    }

    /* Cancelled and did not attend. */
    case "missed.todo": {
      const m = s.missed.find((x) => x.id === str(a, "id"));
      if (!m) throw new FlowError("Not found");
      const item = m.todo[num(a, "index")];
      if (item) item.done = !item.done;
      if (m.status === "new") m.status = "open";
      return item?.done ? "Ticked" : "Unticked";
    }
    case "missed.outcome": {
      const m = s.missed.find((x) => x.id === str(a, "id"));
      if (!m) throw new FlowError("Not found");
      const outcome = str(a, "outcome");
      if (outcome === "hold") {
        const until = num(a, "holdUntilD");
        m.status = "on-hold";
        m.holdUntilD = until;
        m.next = { title: `Review on ${dayShort(until)}`, sub: "Call the family" };
        task(s, `Review ${m.patient} (on hold)`, ME, until, m.id);
      } else if (outcome === "close") {
        m.status = "closed";
        m.outcome = "Referral closed";
        const pt = patientOf(s, m.patientId);
        if (pt) pt.status = "closed";
        notify(s, m.therapistId, "Referral closed", m.patient);
      }
      m.todo = m.todo.map((t) => (t.label.startsWith("Choose") ? { ...t, done: true } : t));
      s.doneToday += 1;
      return outcome === "hold" ? `${m.patient} is on hold` : `${m.patient}'s referral is closed`;
    }

    /* Close-off reminders. */
    case "closeoff.remind": {
      const id = str(a, "therapistId");
      const items = s.closeOff.filter((c) => c.therapistId === id);
      s.reminders.push({
        therapistId: id,
        text: `${actor.name} sent a reminder`,
        sub: `${items.length} to close off`,
        d: 0,
        by: "admin",
      });
      notify(
        s,
        id,
        "Visits to close off",
        `${items.length} visits are waiting to be marked attended, did not attend or cancelled.`,
      );
      s.doneToday += 1;
      return `Reminder sent to ${firstName(therapistOf(s, id)?.name ?? "")}`;
    }
    case "closeoff.catchup": {
      const id = str(a, "therapistId");
      const t = therapistOf(s, id);
      newVisit(s, {
        patient: "Catch-up time · notes and close-offs",
        therapistId: id,
        d: addBusinessDays(0, 1),
        start: 15 * 60 + 30,
        length: 90,
        type: "Case conference",
        place: "Telehealth",
        status: "booked",
        closedOff: false,
        bookedBy: actor.name,
        bookedD: 0,
      });
      notify(
        s,
        id,
        "Catch-up time booked",
        `${dayShort(addBusinessDays(0, 1))} 3:30 pm · 90 min for close-offs`,
      );
      return `Catch-up time booked for ${t ? firstName(t.name) : "the therapist"}`;
    }

    /* Clinical oversight. */
    case "incident.escalate": {
      const i = s.incidents.find((x) => x.id === str(a, "id"));
      if (!i) throw new FlowError("Not found");
      i.status = "escalated";
      i.holder = `Escalated to ${CLINICAL_LEAD}`;
      notify(s, "lead", "Incident escalated", `${i.patient}: ${i.title}`);
      audit(
        s,
        actor,
        "Escalated",
        "over",
        `Incident report ${i.id}`,
        i.patient,
        "Sent to the clinical lead for a decision",
      );
      s.doneToday += 1;
      return `Escalated to ${CLINICAL_LEAD}`;
    }
    case "incident.remind": {
      const i = s.incidents.find((x) => x.id === str(a, "id"));
      if (!i) throw new FlowError("Not found");
      notify(s, "lead", "Reminder", `${i.patient}: ${i.title}`);
      return "Reminder sent to the clinical lead";
    }
    case "clinical.remind":
    case "clinical.escalate":
    case "clinical.reassign": {
      const id = str(a, "therapistId");
      const load = s.clinical.find((x) => x.therapistId === id);
      const t = therapistOf(s, id);
      if (a.type === "clinical.remind") {
        if (load) load.reminded = "Reminded today";
        notify(
          s,
          id,
          "Clinical work overdue",
          "Please sign or send the overdue reports and update plans due for review.",
        );
        return `Reminder sent to ${t ? firstName(t.name) : ""}`;
      }
      if (a.type === "clinical.escalate") {
        if (load) load.reminded = "Clinical lead told";
        notify(s, "lead", "Escalated", `${t?.name}: overdue clinical work`);
        return `Escalated to ${CLINICAL_LEAD}`;
      }
      const to = therapistOf(s, str(a, "to"));
      if (load && to) {
        const moved = load.items.filter((x) => x.kind === "task");
        load.items = load.items.filter((x) => x.kind !== "task");
        load.tasks = 0;
        notify(
          s,
          to.id,
          "Tasks reassigned to you",
          moved.map((x) => x.title).join(" · ") || "Overdue tasks",
        );
      }
      return `Tasks moved to ${to?.name ?? "a colleague"}`;
    }

    /* Records (admin, read only). */
    case "record.action": {
      const patient = str(a, "patient");
      const kind = str(a, "kind");
      const detail = optStr(a, "detail") ?? "";
      const tone: AuditEvent["tone"] =
        kind === "export" ? "neutral" : kind === "send" ? "available" : "neutral";
      const label: Record<string, string> = {
        export: "Exported",
        send: "Sent",
        remind: "Reminded",
        view: "Viewed",
        download: "Downloaded",
      };
      audit(
        s,
        actor,
        label[kind] ?? kind,
        tone,
        optStr(a, "record") ?? "Clinical record",
        patient,
        detail,
      );
      if (kind === "remind")
        notify(s, optStr(a, "therapistId") ?? "sarah-thompson", "Reminder from admin", detail);
      return kind === "export"
        ? "Export ready · recorded in the audit log"
        : kind === "send"
          ? "Sent · recorded in the audit log"
          : "Reminder sent";
    }

    /* Patient app requests. */
    case "app.create": {
      const pt = patientOf(s, str(a, "patientId"));
      if (!pt) throw new FlowError("Patient not found");
      const kind = str(a, "kind") as "health" | "contact" | "address";
      const words = str(a, "words");
      s.appRequests.unshift({
        id: uid("AR"),
        patientId: pt.id,
        patient: pt.name,
        program: pt.program,
        discipline: pt.discipline,
        therapistId: pt.therapistId ?? "sarah-thompson",
        kind,
        summary: words.slice(0, 50),
        from: { name: actor.name, relation: pt.contact.relation },
        receivedD: 0,
        receivedMin: NOW_MIN,
        words,
        now: {
          label:
            kind === "health"
              ? "On file"
              : kind === "address"
                ? "Address on file"
                : "Contact on file",
          value:
            kind === "address"
              ? pt.address
              : kind === "contact"
                ? pt.contact.phone
                : "None recorded",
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
            : [{ icon: "file", text: "Updated everywhere this is used" }],
        status: "new",
      });
      return "Sent. Nothing changes until the Medisense team approves it.";
    }
    case "app.decide": {
      const r = s.appRequests.find((x) => x.id === str(a, "id"));
      if (!r) throw new FlowError("Not found");
      const decision = str(a, "decision");
      if (decision === "decline") {
        const reason = str(a, "reason");
        if (!reason.trim()) throw new FlowError("A reason is required");
        r.status = "declined";
      } else if (decision === "ask") {
        r.status = "asked";
        if (r.patientId)
          notify(
            s,
            r.patientId,
            "Question from Medisense",
            optStr(a, "reason") ?? "Can you tell us more?",
          );
        return `Asked ${firstName(r.from.name)}`;
      } else {
        r.status = "approved";
        const pt = patientOf(s, r.patientId);
        if (pt && r.kind === "health") {
          pt.healthInfo = [...(pt.healthInfo ?? []), { text: r.after, d: 0, read: false }];
          notify(s, r.therapistId, "New health info", `${pt.name}: ${r.after}`);
        }
        if (pt && r.kind === "address") pt.address = r.after;
        if (pt && r.kind === "contact") pt.contact = { ...pt.contact, phone: r.after };
      }
      if (r.patientId)
        notify(
          s,
          r.patientId,
          decision === "decline" ? "Request declined" : "Request approved",
          r.summary,
        );
      s.doneToday += 1;
      return decision === "decline"
        ? "Declined. The family is told why."
        : r.kind === "health"
          ? `Approved and sent to ${firstName(therapistOf(s, r.therapistId)?.name ?? "the therapist")}`
          : "Approved. The record is updated.";
    }
    case "health.read": {
      const pt = patientOf(s, str(a, "patientId"));
      if (!pt) throw new FlowError("Not found");
      if (actor.role === "therapist" && pt.therapistId !== actor.therapistId)
        throw new FlowError("Not your patient");
      pt.healthInfo = (pt.healthInfo ?? []).map((h) => ({ ...h, read: true }));
      return "Marked as read";
    }

    /* Failed texts. */
    case "text.fix": {
      const t = s.texts.find((x) => x.id === str(a, "id"));
      if (!t) throw new FlowError("Not found");
      const number = str(a, "number").replace(/\s+/g, "");
      if (!/^04\d{8}$/.test(number)) {
        throw new FlowError(
          number.startsWith("0") && !number.startsWith("04")
            ? "That's a landline. Landlines can't receive texts."
            : "A mobile has 10 digits and starts with 04",
        );
      }
      t.to.number = `${number.slice(0, 4)} ${number.slice(4, 7)} ${number.slice(7)}`;
      t.status = "fixed";
      if (bool(a, "updateAll")) {
        for (const pt of s.patients)
          if (pt.name === t.patient) pt.contact = { ...pt.contact, phone: t.to.number };
      }
      s.doneToday += 1;
      return bool(a, "resend") ? `Saved and resent to ${t.to.name}` : "Number saved";
    }
    case "text.done": {
      const t = s.texts.find((x) => x.id === str(a, "id"));
      if (t) t.status = "fixed";
      return "Marked as done";
    }

    /* Leave. */
    case "leave.plan": {
      const l = s.leave.find((x) => x.id === str(a, "id"));
      const c = l?.clashes.find((x) => x.id === str(a, "clashId"));
      if (!l || !c) throw new FlowError("Not found");
      const o = c.options[num(a, "option")];
      c.plan = o && o.kind ? o : null;
      return c.plan ? "Planned" : "Still needs a plan";
    }
    case "leave.approve": {
      const l = s.leave.find((x) => x.id === str(a, "id"));
      if (!l) throw new FlowError("Not found");
      const open = l.clashes.filter((c) => !c.plan);
      if (open.length) throw new FlowError(`${open.length} visits need a plan first`);
      l.status = "approved";
      const t = therapistOf(s, l.therapistId);
      notify(
        s,
        l.therapistId,
        "Leave approved",
        `${dayShort(l.fromD)} – ${dayShort(l.toD)}. Your calendar is blocked.`,
      );
      for (const c of l.clashes) {
        // Clashes made from real bookings carry the visit's id, so the plan is applied to it.
        const v = s.visits.find((x) => x.id === c.id && x.status === "booked");
        if (c.plan?.kind === "cover") {
          const cover = s.therapists.find((x) => c.plan?.label.includes(x.name));
          if (cover) {
            if (v) v.therapistId = cover.id;
            notify(
              s,
              cover.id,
              "Cover visit",
              `${c.patient} · ${dayShort(c.d)} ${clock(c.start)} · for ${t?.name}`,
            );
          }
        } else if (c.plan?.kind === "move" && v) {
          v.d = addBusinessDays(l.toD, 1);
          v.confirmed = false;
        } else if (c.plan?.kind === "offer" && v) {
          v.status = "cancelled";
          v.movedTo = "Times offered to the family after the leave";
        }
        if (v?.patientId)
          notify(
            s,
            v.patientId,
            "Visit changed",
            `${c.patient}: ${c.plan?.label ?? "changed"} while ${t ? firstName(t.name) : "your therapist"} is on leave`,
          );
      }
      s.doneToday += 1;
      return `Leave approved. ${l.clashes.length} families texted, cover therapists told.`;
    }
    case "leave.decline": {
      const l = s.leave.find((x) => x.id === str(a, "id"));
      if (!l) throw new FlowError("Not found");
      l.status = "declined";
      notify(s, l.therapistId, "Leave not approved", optStr(a, "reason") ?? "Please talk to Jo");
      return "Declined. The therapist is told.";
    }
    case "leave.create": {
      const therapistId = actor.therapistId ?? optStr(a, "therapistId");
      // Staff without a caseload can request leave in their profile; only therapists' leave is planned here.
      if (!therapistId) return "Leave recorded";
      const fromD = num(a, "fromD");
      const toD = num(a, "toD");
      if (toD < fromD) throw new FlowError("The leave ends before it starts");
      const who = therapistOf(s, therapistId);
      if (!who) throw new FlowError("Therapist not found");
      const colleagues = s.therapists
        .filter((x) => x.id !== therapistId && x.discipline === who.discipline)
        .slice(0, 2);
      const after = addBusinessDays(toD, 1);
      const clashes = s.visits
        .filter(
          (v) =>
            v.therapistId === therapistId && v.d >= fromD && v.d <= toD && v.status === "booked",
        )
        .map((v) => ({
          id: v.id,
          d: v.d,
          start: v.start,
          patient: v.patient,
          program: v.program ?? ("NDIS" as Program),
          type: v.type,
          place: `${v.place}${v.suburb ? ` · ${v.suburb}` : ""}`,
          plan: null,
          options: [
            { kind: null, label: "Choose what to do", sub: "Not planned yet" },
            {
              kind: "move" as const,
              label: `Move to ${dayShort(after)}, ${clock(v.start)}`,
              sub: `Stays with ${firstName(who.name)}`,
            },
            ...colleagues.map((c) => ({
              kind: "cover" as const,
              label: `Cover: ${c.name}`,
              sub: `Same service · ${c.base}`,
            })),
            { kind: "offer" as const, label: "Offer the family 2 times", sub: "After the leave" },
          ],
        }));
      s.leave.unshift({
        id: uid("LV"),
        therapistId,
        type: optStr(a, "leaveType") ?? "Annual leave",
        fromD,
        toD,
        workDays: Math.max(
          1,
          Array.from({ length: toD - fromD + 1 }, (_, i) => fromD + i).filter(isWorkday).length,
        ),
        askedD: 0,
        via: actor.role === "therapist" ? "the therapist portal" : "admin",
        status: "pending",
        clashes,
      });
      notify(
        s,
        "admin",
        "Leave request",
        `${therapistOf(s, therapistId)?.name}: ${dayShort(fromD)} – ${dayShort(toD)}`,
      );
      return clashes.length
        ? `Sent. ${clashes.length} booked visits need a plan before approval.`
        : "Sent for approval";
    }

    case "task.create": {
      const title = str(a, "title");
      task(
        s,
        title,
        optStr(a, "owner") ?? actor.name,
        typeof a.dueD === "number" ? a.dueD : addBusinessDays(0, 1),
        optStr(a, "source") ?? "Admin",
      );
      return `Task added: ${title}`;
    }
    case "notice.read": {
      const to = str(a, "to");
      s.notices = s.notices.map((n) => (n.to === to ? { ...n, read: true } : n));
      return "";
    }
    default:
      throw new FlowError(`Unknown action ${a.type}`);
  }
}
