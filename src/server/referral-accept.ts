import "server-only";
import { ObjectId } from "mongodb";
import type { Discipline, Region } from "@/lib/live/catalogue";
import { intakeRules, type AddPatientInput } from "@/lib/live/intake";
import { needsRiskReview, canMove, type ReferralStatus } from "@/lib/live/referral";
import {
  acceptChecks,
  applyIntakeEdits,
  clinicalReviewRules,
  contactRules,
  fundingCheckRules,
  servicesRules,
  type AcceptIntakeInput,
} from "@/lib/live/referral-intake";
import { slotLabel, therapistVisitLink, todayInput } from "@/lib/live/time";
import { nextAptRef } from "./apt-ref";
import { collections } from "./db";
import { linkReferredPatient } from "./family";
import { UserFacingError } from "./http";
import {
  accountEmailFor,
  assertSlotFree,
  intakeSettings,
  loadVerifiedClinician,
  newPatientOnlyRecord,
  visitRecord,
} from "./intake";
import { adminIds, audit, notify, publish } from "./live";
import { serverLog } from "./log";
import { mrnAccess, mrnHash, nextMrn } from "./mrn";
import type {
  AppointmentDoc,
  ClientDoc,
  ClientNeed,
  ReferralDoc,
  ServiceRecord,
  UserDoc,
} from "./models";
import { initialRecord } from "./participants";
import { can } from "./permissions";
import { carryReferralPhoto } from "./photos";
import { releaseHeldVisits } from "./held-visits";
import {
  emailAccepted,
  fundingDetailsOf,
  fullName,
  isClinical,
  loadReferral,
  log,
  needFor,
  regionForPostcode,
  setStatus,
} from "./referrals";

/*
 * Accepting a referral from the one patient intake modal, in a single step
 * (docs/unified-patient-intake-plan.md, section 4.3). It records the clinical review and the
 * funding check when they are made here, applies the same blockers as the step-by-step flow, then
 * creates the patient, one service request per accepted support, and an optional first visit.
 * The referral's status history still shows each stage it passed through.
 */

export type AcceptIntakeResult = {
  mrn: string;
  clientId: string;
  /** Set when a first visit was booked with the acceptance. */
  appointmentId: string | null;
  ref: string | null;
  summary: string;
};

/** Statuses a referral can still be accepted from. */
const open = (s: ReferralStatus) =>
  s !== "Accepted" && s !== "Declined" && s !== "Withdrawn" && s !== "Closed";

/** The statuses between where a referral is and "Funding Review", where acceptance starts. */
export function stagesBeforeFunding(from: ReferralStatus): ReferralStatus[] {
  const out: ReferralStatus[] = [];
  let now = from;
  if (now === "Submitted") {
    out.push("Under Admin Review");
    now = "Under Admin Review";
  }
  if (now !== "Clinical Triage" && now !== "Funding Review") {
    out.push("Clinical Triage");
    now = "Clinical Triage";
  }
  if (now === "Clinical Triage") out.push("Funding Review");
  return out;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Accepts the referral and creates the patient from what staff confirmed in the modal. */
export async function acceptFromIntake(
  admin: UserDoc,
  referralId: ObjectId,
  input: AcceptIntakeInput,
): Promise<AcceptIntakeResult> {
  const db = await collections();
  const r = await loadReferral(referralId);

  // A retry after a lost response returns the booking already made.
  if (input.visit) {
    const earlier = await db.appointments.findOne({ idempotencyKey: input.visit.idempotencyKey });
    if (earlier && r.clientId) {
      const client = await db.clients.findOne({ _id: r.clientId }, { projection: { mrn: 1 } });
      return {
        mrn: client?.mrn ?? r.mrn ?? "",
        clientId: r.clientId.toHexString(),
        appointmentId: earlier._id.toHexString(),
        ref: earlier.ref ?? null,
        summary: `${earlier.ref ?? "The visit"} is already booked, ${slotLabel(earlier.start)}.`,
      };
    }
  }
  if (!open(r.status)) {
    throw new UserFacingError(`A referral that is ${r.status} can't be accepted.`, 409);
  }

  /* ---- what was confirmed or corrected, and the checks every acceptance passes ---- */
  const data = applyIntakeEdits(r.data, input);
  const issues = [
    ...servicesRules(data.supports).map((i) => ({ ...i, path: ["supports", ...i.path.slice(1)] })),
    ...contactRules(input.contacts),
    ...(input.fundingCheck ? fundingCheckRules(input.fundingCheck) : []),
  ];
  const riskReported = needsRiskReview(data);
  if (input.clinicalReview) {
    if (!isClinical(admin)) {
      throw new UserFacingError("Only a Clinical Lead can make the clinical triage decision.", 409);
    }
    issues.push(...clinicalReviewRules(input.clinicalReview, riskReported));
  }
  const outcome = intakeRules(
    { core: input.core, sections: input.sections, notApplicable: input.notApplicable },
    await intakeSettings(),
    todayInput(),
  );
  issues.push(...outcome.blockers);
  if (issues.length) throw new UserFacingError(issues.map((i) => i.message).join(". "), 400);

  const review = input.clinicalReview ?? r.triage;
  // A review recorded earlier is held to the same rule: a reported risk needs its plan.
  if (
    !input.clinicalReview &&
    r.triage?.decision === "Accepted" &&
    riskReported &&
    (!r.triage.riskAction || !r.triage.precaution)
  ) {
    throw new UserFacingError(
      "Record how the reported risk will be managed, and the precaution.",
      409,
    );
  }
  const funding = input.fundingCheck ?? r.fundingReview;
  const region: Region | null =
    input.region ?? r.region ?? regionForPostcode(data.participant.address.postcode);
  const decision =
    input.duplicate ??
    (r.duplicateDecision
      ? { clientId: r.duplicateDecision.clientId?.toHexString() ?? null }
      : undefined);
  if (
    decision?.clientId &&
    !r.duplicates.some((d) => d.kind === "patient" && d.id === decision.clientId)
  ) {
    throw new UserFacingError("Choose one of the possible matches.", 400);
  }
  const decided = data.supports.map((s, i) => ({
    s,
    i,
    decision: input.choices[String(i)]?.decision ?? ("Accepted" as const),
    reason: input.choices[String(i)]?.reason ?? "",
  }));
  const blockers = acceptChecks({
    clinicalReview: review,
    fundingCheck: funding,
    region,
    duplicateUndecided: r.duplicates.length > 0 && !decision,
    services: data.supports.map((_, i) => input.choices[String(i)]),
  });
  if (blockers.length) throw new UserFacingError(blockers.join(" "), 409);

  /* ---- the first visit, checked before anything is written ---- */
  const now = new Date();
  const needs: ClientNeed[] = [];
  const services: ServiceRecord[] = decided.map((d) => {
    let needId: string | null = null;
    if (d.decision === "Accepted") {
      const need = needFor(
        { ...r, data },
        d.s,
        input.otherDisciplines[String(d.i)] as Discipline | undefined,
      );
      needs.push(need);
      needId = need.id;
    }
    return {
      index: d.i,
      support: d.s.support,
      decision: d.decision,
      reason: d.reason,
      needId,
      byName: admin.name,
      at: now,
    };
  });
  const visitService = input.visit ? services[input.visit.serviceIndex] : null;
  const visitNeed = visitService?.needId ? needs.find((n) => n.id === visitService.needId) : null;
  if (input.visit && !visitNeed) {
    throw new UserFacingError("Choose an accepted service for the first visit.", 400);
  }
  const clinician =
    input.visit && visitNeed
      ? await loadVerifiedClinician(db, input.visit.therapistId, visitNeed.discipline)
      : null;
  if (input.visit && clinician) {
    await assertSlotFree(db, clinician, new Date(input.visit.start), input.visit.minutes);
  }

  /* ---- record the clinical and funding decisions, walking the referral to funding review ---- */
  const triage = input.clinicalReview
    ? { ...input.clinicalReview, byName: admin.name, at: now }
    : (r.triage ?? null);
  const fundingReview = input.fundingCheck
    ? { ...input.fundingCheck, byName: admin.name, at: now }
    : (r.fundingReview ?? null);
  const duplicateDecision = input.duplicate
    ? {
        clientId: input.duplicate.clientId ? new ObjectId(input.duplicate.clientId) : null,
        byName: admin.name,
        at: now,
      }
    : (r.duplicateDecision ?? null);
  const decisions: Partial<ReferralDoc> = { triage, fundingReview, region, duplicateDecision };
  let current: ReferralDoc = { ...r, ...decisions };
  const chain = stagesBeforeFunding(r.status);
  if (!chain.length) {
    await db.referrals.updateOne({ _id: r._id }, { $set: { ...decisions, updatedAt: now } });
  }
  for (const [i, to] of chain.entries()) {
    if (!canMove(current.status, to)) {
      throw new UserFacingError(`A referral that is ${current.status} can't move to ${to}.`, 409);
    }
    const last = i === chain.length - 1;
    current = await setStatus(
      current,
      to,
      admin.name,
      to === "Funding Review"
        ? `Clinical decision: ${triage?.decision ?? "Accepted"}`
        : "Reviewed in the intake form",
      last ? decisions : {},
    );
  }

  /* ---- the patient, their services and the first visit ---- */
  const result = {
    mrn: "",
    clientId: "",
    appointmentId: null as string | null,
    ref: null as string | null,
  };
  let clientId: ObjectId;
  const precaution = [input.sections.clinical?.precautions, triage?.precaution]
    .filter((p): p is string => Boolean(p?.trim()))
    .join("\n");
  const notes = [
    data.clinical.diagnosis && `Diagnosis (reported): ${data.clinical.diagnosis}`,
    data.goals && `Goals: ${data.goals}`,
    data.comments && `Comments: ${data.comments}`,
    data.clinical.personPresent && `Must be present: ${data.clinical.personPresentDetails}`,
  ]
    .filter(Boolean)
    .join("\n");
  const linkedId = decision?.clientId ? new ObjectId(decision.clientId) : null;
  const session = db.db.client.startSession();
  let appointment: AppointmentDoc | null = null;
  let patientUserId: ObjectId | null = null;
  try {
    if (linkedId) {
      const existing = await db.clients.findOne({ _id: linkedId });
      if (!existing) throw new UserFacingError("The linked patient record no longer exists.", 409);
      // A discharged patient starts again; an active one keeps the services they already have.
      const already = new Set(existing.discharged ? [] : existing.needs.map((n) => n.support));
      const fresh = needs.filter((n) => !already.has(n.support));
      const opened = existing.needs.filter((n) => n.referralId?.equals(r._id));
      if (!fresh.length && !opened.length) {
        throw new UserFacingError("The patient already has every support requested.", 409);
      }
      for (const s of services) {
        const own = opened.find((n) => n.support === s.support);
        if (own && !fresh.some((n) => n.id === s.needId)) s.needId = own.id;
      }
      const mrn = existing.mrn ?? r.mrn ?? (await nextMrn(db.db, now));
      if (!existing.mrn) {
        await db.users.updateOne(
          { _id: existing.userId },
          { $set: { invite: { codeHash: mrnHash(mrn), ...mrnAccess(now) } } },
        );
      }
      clientId = linkedId;
      patientUserId = existing.userId;
      result.mrn = mrn;
      const booked = visitNeed
        ? (fresh.find((n) => n.id === visitNeed.id) ?? opened.find((n) => n.id === visitNeed.id))
        : null;
      const assigned =
        clinician && booked
          ? { ...booked, therapistId: clinician._id, status: "assigned" as const }
          : null;
      const finalFresh = fresh.map((n) => (assigned && n.id === assigned.id ? assigned : n));
      if (input.visit && clinician && visitNeed) {
        appointment = visitFor(
          input,
          r,
          clinician._id,
          clientId,
          assigned?.id ?? visitNeed.id,
          now,
          await nextAptRef(),
          visitNeed.discipline,
        );
      }
      await session.withTransaction(async () => {
        await db.clients.updateOne(
          { _id: linkedId },
          {
            $push: { needs: { $each: finalFresh } },
            $set: {
              mrn,
              discharged: null,
              ...(precaution
                ? { precautions: [existing.precautions, precaution].filter(Boolean).join("\n") }
                : {}),
            },
          },
          { session },
        );
        if (assigned && !fresh.some((n) => n.id === assigned.id)) {
          await db.clients.updateOne(
            { _id: linkedId, "needs.id": assigned.id },
            { $set: { "needs.$.therapistId": clinician!._id, "needs.$.status": "assigned" } },
            { session },
          );
        }
        if (appointment) await db.appointments.insertOne(appointment, { session });
      });
    } else {
      clientId = new ObjectId();
      const userId = new ObjectId();
      patientUserId = userId;
      const accountEmail = await accountEmailFor(input.core.email, clientId);
      const mrn = r.mrn ?? (await nextMrn(db.db, now));
      result.mrn = mrn;
      const assignedNeeds = needs.map((n) =>
        clinician && visitNeed && n.id === visitNeed.id
          ? { ...n, therapistId: clinician._id, status: "assigned" as const }
          : n,
      );
      const base = newPatientOnlyRecord(
        {
          core: input.core,
          sections: input.sections,
          notApplicable: input.notApplicable,
          duplicateNote: input.duplicateNote,
        },
        { clientId, userId, createdBy: admin._id, mrn, byName: admin.name, at: now, outcome },
      );
      const client = withReferralRecord(base, {
        referral: { ...r, data, triage, fundingReview },
        needs: assignedNeeds,
        notes,
        precaution,
        region: region!,
      });
      if (input.visit && clinician && visitNeed) {
        appointment = visitFor(
          input,
          r,
          clinician._id,
          clientId,
          visitNeed.id,
          now,
          await nextAptRef(),
          visitNeed.discipline,
        );
      }
      await session.withTransaction(async () => {
        await db.users.insertOne(
          {
            _id: userId,
            email: accountEmail,
            name: client.name,
            role: "client",
            passwordHash: null,
            invite: { codeHash: mrnHash(mrn), ...mrnAccess(now) },
            therapistId: null,
            clientId,
            phone: input.core.phone || null,
            createdAt: now,
          },
          { session },
        );
        await db.clients.insertOne(client, { session });
        if (appointment) await db.appointments.insertOne(appointment, { session });
      });
    }
  } catch (e) {
    if ((e as { code?: number }).code === 11000) {
      throw new UserFacingError(
        "An account already uses this email, or this time was just taken.",
        409,
      );
    }
    throw e;
  } finally {
    await session.endSession();
  }

  /* ---- after the commit: documents, funding, status, notices ---- */
  await carryReferralPhoto(r._id, clientId);
  await db.documents.updateMany({ referralId: r._id }, { $set: { clientId } });
  {
    const { planFromReferral } = await import("./funding");
    await planFromReferral({ ...r, data }, clientId, admin.name);
    await db.fundingPlans.updateMany({ referralId: r._id }, { $set: { clientId } });
  }
  const held = services.filter((x) => x.decision === "Waitlisted").length;
  const declined = services.filter((x) => x.decision === "Declined").length;
  const updated = await setStatus(
    current,
    "Accepted",
    admin.name,
    [
      `${plural(needs.length, "service request")} created`,
      held && `${held} waitlisted`,
      declined && `${declined} declined`,
    ]
      .filter(Boolean)
      .join(", "),
    {
      clientId,
      services,
      outcome: { reason: "Ready for booking", byName: admin.name, at: new Date() },
    },
  );
  await emailAccepted(
    updated,
    needs.map((n) => n.support),
  ).catch((e: unknown) =>
    serverLog(`Referral accepted email failed: ${e instanceof Error ? e.message : String(e)}`),
  );
  await log(
    admin.name,
    admin._id,
    `Accepted the referral in the intake form; ${plural(needs.length, "service request")} ready for matching${services
      .filter((x) => x.decision !== "Accepted")
      .map((x) => `; ${x.support} ${x.decision.toLowerCase()}: ${x.reason}`)
      .join("")}`,
    updated,
  );
  await audit(
    admin,
    `Accepted referral ${r.reference}: ${needs.map((n) => n.support).join(", ")}${appointment ? `; booked ${appointment.ref ?? "a visit"} ${slotLabel(appointment.start)}` : ""}`,
    clientId,
  );
  // Visits held while this referral was reviewed are confirmed, or sent to the clinician to accept.
  await releaseHeldVisits(r._id, admin);
  if (r.referredBy) {
    await linkReferredPatient(r.referredBy.userId, clientId, fullName(data), {
      id: admin._id,
      name: admin.name,
    }).catch((e: unknown) =>
      serverLog(`Referral family link failed: ${e instanceof Error ? e.message : String(e)}`),
    );
  }
  await tellAccepted(admin, {
    reference: r.reference,
    clientId,
    mrn: result.mrn,
    patientUserId,
    appointment,
    clinicianId: clinician?.userId ?? null,
  }).catch((e: unknown) =>
    serverLog(
      `Referral accepted notification failed: ${e instanceof Error ? e.message : String(e)}`,
    ),
  );
  await publish(await adminIds(), "care", { clientId: clientId.toHexString() });

  result.clientId = clientId.toHexString();
  result.appointmentId = appointment?._id.toHexString() ?? null;
  result.ref = appointment?.ref ?? null;
  return {
    ...result,
    summary: `${fullName(data)} was added as ${result.mrn}. ${plural(needs.length, "service request")}${appointment ? `, and ${appointment.ref ?? "a visit"} booked for ${slotLabel(appointment.start)}` : " ready for matching"}.`,
  };
}

/** The first visit, in the shape the add-patient booking already builds. */
function visitFor(
  input: AcceptIntakeInput,
  r: ReferralDoc,
  therapistId: ObjectId,
  clientId: ObjectId,
  needId: string,
  at: Date,
  ref: string,
  discipline: Discipline,
): AppointmentDoc {
  const v = input.visit!;
  const asBooking: AddPatientInput = {
    mode: "existing",
    clientId: clientId.toHexString(),
    idempotencyKey: v.idempotencyKey,
    core: {
      urgency: "routine",
      urgencyNote: "",
      ...input.core,
      discipline,
      visitPurpose: v.visitPurpose,
      setting: v.setting,
      therapistId: therapistId.toHexString(),
      start: v.start,
      minutes: v.minutes,
      reason: v.reason,
      place: v.place,
    },
    sections: input.sections,
    notApplicable: input.notApplicable,
    duplicateNote: "",
  };
  return visitRecord(asBooking, {
    appointmentId: new ObjectId(),
    clientId,
    therapistId,
    needId,
    ref,
    at,
    referralId: r._id,
  });
}

/**
 * The patient record for an accepted referral: the add-patient record, plus the service requests,
 * notes, precautions and funding payer the referral carries, and the contacts it names.
 */
export function withReferralRecord(
  base: ClientDoc,
  ctx: {
    referral: ReferralDoc;
    needs: ClientNeed[];
    notes: string;
    precaution: string;
    region: Region;
  },
): ClientDoc {
  const built = initialRecord({ ...base, needs: ctx.needs }, ctx.referral);
  const seen = new Set(
    (base.contacts ?? []).map((c) => `${c.name.toLowerCase()}|${c.email.toLowerCase()}`),
  );
  const extra = built.contacts.filter(
    (c) => !seen.has(`${c.name.toLowerCase()}|${c.email.toLowerCase()}`),
  );
  const consents = (base.consents ?? built.consents).map((c) => ({ ...c }));
  const care = consents.find((c) => c.key === "general-care");
  const recorded = ctx.referral.fundingReview?.consentRecorded;
  if (care && care.state !== "Given" && recorded) {
    const note = "Recorded at funding review";
    Object.assign(care, {
      state: "Given",
      version: "2026.1",
      respondent: ctx.referral.data.signatory.name || base.name,
      recordedBy: ctx.referral.fundingReview!.byName,
      at: ctx.referral.fundingReview!.at,
      note,
    });
    care.history.push({
      state: "Given",
      respondent: care.respondent,
      recordedBy: care.recordedBy,
      at: care.at!,
      note,
    });
  }
  return {
    ...base,
    region: ctx.region,
    needs: ctx.needs,
    notes: ctx.notes,
    precautions: ctx.precaution || null,
    fundingDetails: fundingDetailsOf(ctx.referral.data),
    contacts: [...(base.contacts ?? []), ...extra],
    consents,
    profile: base.profile
      ? {
          ...base.profile,
          contactTime: base.profile.contactTime || ctx.referral.data.booking.preferredTime,
        }
      : built.profile,
  };
}

async function tellAccepted(
  admin: Pick<UserDoc, "_id">,
  args: {
    reference: string;
    clientId: ObjectId;
    mrn: string;
    patientUserId: ObjectId | null;
    appointment: AppointmentDoc | null;
    clinicianId: ObjectId | null;
  },
) {
  const href = `/care/${args.clientId.toHexString()}`;
  const team = (await adminIds()).filter((id) => !id.equals(admin._id));
  await notify(team, {
    title: `Referral ${args.reference} accepted`,
    body: `Patient ${args.mrn} is on the list. ${args.appointment ? "A first visit is booked." : "Their services are waiting for a therapist."}`,
    href,
  });
  if (args.patientUserId) {
    await notify([args.patientUserId], {
      title: "Your referral was accepted",
      body: args.appointment
        ? `Your first visit is ${slotLabel(args.appointment.start)}.`
        : "We'll be in touch to arrange your first visit.",
      href: "/mobile/patient",
    });
  }
  if (args.appointment && args.clinicianId) {
    await notify([args.clinicianId], {
      title: `New visit: ${slotLabel(args.appointment.start)}`,
      body: "A new patient was accepted and booked with you.",
      href: therapistVisitLink(args.appointment._id.toHexString(), args.appointment.start),
    });
  }
}

export { can as canAcceptReferral };
