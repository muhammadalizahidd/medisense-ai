import {
  audit,
  bool,
  FlowError,
  mine,
  newVisit,
  notify,
  num,
  optStr,
  refOf,
  requestIn,
  str,
  task,
  uid,
  visitOf,
  type Actor,
  type FlowAction,
} from "./action-kit";
import {
  adminsOf,
  bookingChecks,
  firstName,
  firstPlace,
  leadOf,
  patientOf,
  serviceToMatch,
  suggestSlots,
  therapistOf,
  unmatched,
  FIRST_VISIT_MIN,
} from "./derive";
import { isChildVisit, isFree, outsideHours, personBlock } from "./people";
import { applyIntakeAction } from "./intake-actions";
import { applyPeopleAction } from "./people-actions";
import { applyPortalAction, bookedFrom, closeChangesFor, releaseHeld } from "./portal-actions";
import { flagDuplicates, matchesFor } from "./referral-duplicates";
import { queueMessage } from "./referrer-messages";
import { addBusinessDays, clock, dayShort, isShortNotice, must, nowMin } from "./time";
import { closeOffId } from "./roll";
import {
  PLACES,
  SERVICE_NAME,
  VISIT_TYPES,
  type AuditEvent,
  type ChangeKind,
  type Discipline,
  type FlowState,
  type LiveMatch,
  type Place,
  type Program,
  type PastOffer,
  type Referral,
  type Visit,
  type VisitType,
} from "./types";

export { FlowError, type Actor, type FlowAction } from "./action-kit";

const fullName = (r: Referral) => `${r.first} ${r.last}`;

/** Opens the follow-up for a visit that didn't go ahead, in Cancelled and did not attend. */
function missedCase(
  s: FlowState,
  v: Visit,
  what: "cancelled" | "dna",
  reason: string,
  byName: string,
) {
  const pt = patientOf(s, v.patientId);
  const short = what === "cancelled" && isShortNotice(0, nowMin(), v.d, v.start);
  const prior = s.missed.find((m) => m.patientId && m.patientId === v.patientId);
  const told = what === "cancelled" ? "Cancelled" : "Did not attend";
  const therapist = firstName(therapistOf(s, v.therapistId)?.name ?? "Therapist");
  s.missed.unshift({
    id: uid("MS"),
    patientId: v.patientId,
    patient: v.patient,
    program: v.program ?? "NDIS",
    discipline: therapistOf(s, v.therapistId)?.discipline ?? pt?.discipline ?? "OT",
    therapistId: v.therapistId,
    contact: pt?.contact ?? { name: "Family", relation: "contact", phone: "", method: "call" },
    what,
    summary: `${dayShort(v.d)} ${clock(v.start)} ${v.type.toLowerCase()} · ${reason}${short ? ", short notice" : ""}`,
    streak: prior ? prior.streak + 1 : 1,
    shortNotice: short,
    next: {
      title: `Call ${pt ? firstName(pt.contact.name) : "the family"}`,
      sub: "Offer a new time",
    },
    whenD: 0,
    whenMin: nowMin(),
    status: "new",
    history: [
      {
        title: `${dayShort(v.d)} · ${clock(v.start)} · ${v.type}`,
        sub: `${told} ${dayShort(0)} ${clock(nowMin())} by ${byName} · ${reason}`,
      },
    ],
    todo: [
      {
        label:
          what === "cancelled"
            ? `${therapist} told · visit removed from the day`
            : `${therapist} recorded it at the visit`,
        done: true,
      },
      { label: "Call the family", done: false },
      { label: "Choose what happens next", done: false },
    ],
    suggestion: pt?.preferences
      ? `Family prefers ${pt.preferences}.`
      : "Offer the next free time with the same therapist.",
  });
  if (what === "dna") s.month.dna += 1;
  else s.month.cancelled += 1;
  if (short) s.month.shortNotice += 1;
}

/** Applies one action and returns the toast message. Throws FlowError for a blocked action. */
/** Moves the current offer to the list of therapists already asked. */
function endOffer(r: Referral, outcome: PastOffer["outcome"]) {
  if (!r.offer) return;
  const { therapistId, reply, sentD, discipline } = r.offer;
  r.pastOffers = [
    { therapistId, outcome, reply, sentD, endedD: 0, discipline },
    ...(r.pastOffers ?? []),
  ];
}

/** How long a first visit is when nobody has said otherwise. */

const offerOpen = (r: Referral) => r.offer?.status === "waiting" || r.offer?.status === "suggested";

/** The visit already in a therapist's day at this time, if there is one. */
const busyAt = (
  s: FlowState,
  therapistId: string,
  at: { d: number; start: number },
  length: number,
  ignoreId?: string,
) =>
  s.visits.find(
    (v) =>
      v.therapistId === therapistId &&
      v.d === at.d &&
      v.id !== ignoreId &&
      v.status !== "cancelled" &&
      at.start < v.start + v.length &&
      v.start < at.start + length,
  );

/** Files the form has already uploaded. */
const filesIn = (v: unknown) =>
  (Array.isArray(v) ? (v as Record<string, unknown>[]) : []).flatMap((x) =>
    typeof x?.id === "string" && typeof x.name === "string"
      ? [{ id: x.id, name: x.name, size: String(x.size ?? "") }]
      : [],
  );

export function applyAction(s: FlowState, a: FlowAction, actor: Actor): string {
  switch (a.type) {
    /* Referrals. */
    case "referral.assign": {
      const r = refOf(s, str(a, "id"));
      r.owner = optStr(a, "owner") ?? actor.name;
      r.activity.push({ text: `Owner set to ${r.owner}`, d: 0, min: nowMin() });
      s.doneToday += 1;
      return `${fullName(r)} is now owned by ${r.owner}`;
    }
    case "referral.chase": {
      const r = refOf(s, str(a, "id"));
      const who = r.program === "Workers Comp" ? "insurer" : "GP";
      r.activity.push({ text: `Chased the ${who} for the missing item`, d: 0, min: nowMin() });
      r.waitNote = `chased ${dayShort(0)} ${clock(nowMin())}`;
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
        min: nowMin(),
      });
      r.notSame = [
        ...new Set([...(r.notSame ?? []), ...matchesFor(s, r).map((m) => `${m.kind}:${m.id}`)]),
      ];
      return "Checked: not a duplicate";
    }
    case "referral.askInfo": {
      const r = refOf(s, str(a, "id"));
      r.stage = "needs-info";
      r.waitNote = `asked ${dayShort(0)} ${clock(nowMin())}`;
      r.activity.push({ text: `Asked for more info: ${str(a, "text")}`, d: 0, min: nowMin() });
      // Someone who asked from their own account answers there.
      if (r.request) return `Moved to Needs info. ${r.request.by} can answer in their account.`;
      if (r.liveId) {
        r.waitNote = "phone the referrer";
        task(
          s,
          `Phone ${r.referrer.name} about ${fullName(r)}`,
          r.owner ?? actor.name,
          addBusinessDays(0, 1),
          r.id,
        );
        return `Moved to Needs info. Phone ${r.referrer.name}${r.referrer.phone ? ` on ${r.referrer.phone}` : ""}, then record the answer.`;
      }
      queueMessage(s, "info", r, {
        items: str(a, "text")
          .replace(/^please send:?\s*/i, "")
          .replace(/\.$/, "")
          .split(/,\s+|\n/)
          .filter(Boolean),
      });
      return `Moved to Needs info. ${r.referrer.name} was asked.`;
    }
    case "referral.answer": {
      const r = refOf(s, str(a, "id"));
      if (r.stage !== "needs-info") throw new FlowError("Nothing is waiting for an answer");
      const text = str(a, "text").trim();
      if (!text) throw new FlowError("Write what they told you");
      r.stage = "needs-review";
      r.waitNote = undefined;
      r.activity.push({ text: `Answer recorded by ${actor.name}: ${text}`, d: 0, min: nowMin() });
      const call = `Phone ${r.referrer.name} about ${fullName(r)}`;
      for (const t of s.tasks) if (!t.done && t.source === r.id && t.title === call) t.done = true;
      return "Answer recorded. Back in Needs review.";
    }
    case "referral.decline": {
      const r = refOf(s, str(a, "id"));
      const reason = str(a, "reason");
      if (!reason.trim()) throw new FlowError("A reason is required");
      r.stage = "declined";
      r.declineReason = reason;
      r.declineMessage = optStr(a, "message")?.trim() || reason;
      r.pills = [{ label: reason, tone: "neutral" }];
      r.activity.push({ text: `Declined by ${actor.name}: ${reason}`, d: 0, min: nowMin() });
      queueMessage(s, "declined", r);
      s.doneToday += 1;
      return `${fullName(r)} declined. Check the message to the referrer before it goes.`;
    }
    case "referral.decide": {
      const r = refOf(s, str(a, "id"));
      const decisions = a.decisions;
      if (!Array.isArray(decisions)) throw new FlowError("Choose a decision for each service");
      const onlyDeclines = (decisions as Record<string, unknown>[]).every(
        (x) => x.decision === "decline",
      );
      if ((r.behaviours || r.risk) && !r.clinicalCheck && !onlyDeclines) {
        throw new FlowError(
          "This referral reports a risk. The clinical lead needs to check it before it's accepted.",
        );
      }
      for (const item of decisions as Record<string, unknown>[]) {
        const svc = r.services.find((x) => x.discipline === item.discipline);
        if (!svc) continue;
        // A service a therapist has already taken is settled; changing it is a change of therapist.
        if (svc.therapistId) continue;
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
            r.owner ?? actor.name,
            svc.reviewD,
            r.id,
          );
        }
      }
      const accepted = r.services.filter((x) => x.decision === "accept");
      if (accepted.length) {
        if (r.stage !== "matched" || !offerOpen(r))
          r.stage = unmatched(r).length ? "ready" : "matched";
        r.acceptedD ??= 0;
        r.acceptedMin ??= nowMin();
        // Someone else may already have this name; only a match a person confirmed shares a record.
        const plain = `${r.first}-${r.last}`.toLowerCase().replace(/\s+/g, "-");
        const id =
          r.patientId ??
          (s.patients.some((x) => x.id === plain) ? `${plain}-${r.id.toLowerCase()}` : plain);
        r.patientId = id;
        const back = s.patients.find((x) => x.id === id && x.status === "closed");
        if (back) {
          // Someone who had finished comes back as a new start, on the record they already have.
          back.status = "needs-therapist";
          back.therapistId = null;
          back.discipline = must(accepted[0], "accepted service").discipline;
          back.referralId = r.id;
        }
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
            liveClientId: r.liveClientId,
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
        min: nowMin(),
      });
      const outcome = accepted.length
        ? "accepted"
        : r.stage === "waitlisted"
          ? "waitlist"
          : "declined";
      if (bool(a, "send") || outcome === "declined")
        queueMessage(s, outcome, r, { text: optStr(a, "message") });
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
      if (!first || !last) throw new FlowError("Add the patient's first and last name");
      const missing = Array.isArray(form.missing) ? (form.missing as string[]) : [];
      const services = Array.isArray(form.services)
        ? (form.services as Record<string, string>[])
        : [];
      const top = Math.max(142, ...s.referrals.map((r) => Number(r.id.slice(4)) || 0));
      const id = `REF-${String(top + 1).padStart(4, "0")}`;
      const draft = bool(a, "draft");
      const fileKey = optStr(a, "fileKey") ?? "";
      const added = fileKey ? filesIn(form.files) : [];
      const behaviours =
        typeof form.behaviours === "string" && form.behaviours ? form.behaviours : null;
      const typed = Object.entries(form).filter(
        (x): x is [string, string] => typeof x[1] === "string" && x[1] !== "",
      );
      const r: Referral = {
        id,
        uid: optStr(a, "uid") ?? crypto.randomUUID(),
        form: Object.fromEntries(typed),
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
        entered: true,
        request: requestIn(a.request),
        medicare: String(form.medicare ?? "") || undefined,
        planLine: String(form.fundingRef ?? "") || undefined,
        emailId: optStr(a, "emailId"),
        liveMatches: Array.isArray(a.liveMatches) ? (a.liveMatches as LiveMatch[]) : undefined,
        receivedD: typeof a.receivedD === "number" ? a.receivedD : 0,
        receivedMin: typeof a.receivedMin === "number" ? a.receivedMin : nowMin(),
        stage: missing.length ? "needs-info" : "needs-review",
        // A website referral arrives with no owner; the inbox flags it until someone takes it.
        owner: form.owner === null || form.owner === "" ? null : String(form.owner ?? actor.name),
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
          email: String(form.bookEmail ?? "") || undefined,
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
            min: nowMin(),
          },
          ...(draft
            ? []
            : [
                {
                  text: `Consent still to be signed by ${String(form.signName || "the signatory")}`,
                  d: 0,
                  min: nowMin(),
                },
              ]),
        ],
        documents: added.map((x) => ({
          name: x.name,
          meta: `${x.size} · added by ${actor.name}`,
          kind: "file",
          id: x.id,
        })),
        fileKeys: added.length ? [fileKey] : undefined,
      };
      const editId = optStr(a, "editId");
      const uid = optStr(a, "uid");
      // Pressing Save twice, or a retry, finds the one already made.
      const existing = s.referrals.find((x) => (editId ? x.id === editId : !!uid && x.uid === uid));
      if (existing) {
        const keep = {
          id: existing.id,
          uid: existing.uid ?? r.uid,
          pastOffers: existing.pastOffers,
          receivedD: existing.receivedD,
          receivedMin: existing.receivedMin,
          owner: r.owner,
          // A check covers the risk it was made for: a changed one is checked again.
          clinicalCheck:
            existing.behaviours === r.behaviours && existing.risk === r.risk
              ? existing.clinicalCheck
              : undefined,
          documents: [...existing.documents, ...r.documents],
          fileKeys: [...new Set([...(existing.fileKeys ?? []), ...(r.fileKeys ?? [])])],
          patientId: existing.patientId,
          offer: existing.offer,
          entered: existing.entered,
          liveId: existing.liveId,
          liveClientId: existing.liveClientId,
          request: existing.request,
          liveMatches: existing.liveMatches,
          notSame: existing.notSame,
          emailId: existing.emailId,
          medicare: r.medicare ?? existing.medicare,
          planLine: r.planLine ?? existing.planLine,
        };
        const stage =
          existing.stage === "needs-review" || existing.stage === "needs-info"
            ? r.stage
            : existing.stage;
        // What was already decided about a service stays decided when its details are corrected.
        const services = r.services.map((x) => {
          const was = existing.services.find((y) => y.discipline === x.discipline);
          if (!was) return x;
          const { decision, reason, reviewD, therapistId } = was;
          return { ...x, decision, reason, reviewD, therapistId };
        });
        for (const was of existing.services)
          if (was.therapistId && !services.some((x) => x.discipline === was.discipline))
            services.push(was);
        const { told, acceptedD, acceptedMin, note } = existing;
        Object.assign(existing, r, keep, {
          stage,
          services,
          told,
          acceptedD,
          acceptedMin,
          note,
          activity: [
            ...existing.activity,
            { text: `Referral edited by ${actor.name}`, d: 0, min: nowMin() },
          ],
        });
        // The edit replaced the pills, and a new name or birthday can match someone else.
        flagDuplicates(s, existing);
        return `Changes saved to ${first} ${last}'s referral`;
      }
      s.referrals.unshift(r);
      const own = optStr(a, "liveClientId");
      if (own) {
        // Sent from their own account, or found by an admin, so who they are isn't in question.
        r.liveClientId = own;
        r.patientId = s.patients.find((p) => p.liveClientId === own)?.id;
        r.notSame = [`record:${own}`];
        r.pills = [{ label: "Existing patient", tone: "neutral" }, ...r.pills];
      }
      const known = flagDuplicates(s, r);
      // One that arrived days ago (after an outage) isn't greeted late.
      if (!draft && !bool(a, "quiet") && r.receivedD >= -1) queueMessage(s, "received", r);
      if (known) return `Saved. ${first} ${last} may already be known: check the duplicate first.`;
      return draft
        ? `Draft saved for ${first} ${last}`
        : `Saved to ${missing.length ? "Needs info" : "Needs review"}. Consent still to be signed.`;
    }
    case "referral.admit": {
      // Add patient, or a referral accepted from the same form: save, accept, and offer if chosen.
      const requestId = optStr(a, "requestId");
      const known =
        optStr(a, "editId") ?? s.referrals.find((x) => requestId && x.uid === requestId)?.id;
      const before = known ? refOf(s, known) : undefined;
      if (before && (before.stage === "ready" || before.stage === "matched"))
        return `${before.first} is already a patient`;
      if (before?.stage === "declined") throw new FlowError("This referral was declined");
      const saved = applyAction(
        s,
        {
          type: "referral.add",
          form: a.form,
          editId: known,
          uid: requestId,
          liveMatches: a.liveMatches,
          liveClientId: a.liveClientId,
          fileKey: a.fileKey,
          quiet: true,
        },
        actor,
      );
      const r = known ? refOf(s, known) : must(s.referrals[0], "new referral");
      // Both of these need another person or another look, so the answers are kept as a referral.
      if (r.pills.some((p) => p.label === "Possible duplicate")) return saved;
      if ((r.behaviours || r.risk) && !r.clinicalCheck)
        return `Saved as ${r.id}. The clinical lead needs to check the reported risk before ${r.first} can be accepted.`;
      if (!r.services.length)
        throw new FlowError("Choose at least one service our therapists deliver");
      const message = applyAction(
        s,
        {
          type: "referral.decide",
          id: r.id,
          send: bool(a, "send"),
          decisions: r.services.map((x) => ({ discipline: x.discipline, decision: "accept" })),
        },
        actor,
      );
      if (!a.offer || typeof a.offer !== "object") return message;
      return applyAction(s, { ...a.offer, type: "referral.offer", id: r.id }, actor);
    }
    case "referral.told": {
      const r = refOf(s, str(a, "id"));
      if (r.told?.state !== "waiting") throw new FlowError("Nobody is waiting to hear about this");
      const how = str(a, "how");
      r.told = { state: "done", by: actor.name, how, onD: 0 };
      r.activity.push({ text: `Told by ${actor.name} · ${how}`, d: 0, min: nowMin() });
      audit(s, actor, "Told about decision", "neutral", `Referral ${r.id}`, fullName(r), how);
      return `Recorded: ${firstName(r.bookingContact.name) || r.first} has been told`;
    }
    case "system.liveReferral": {
      // The person who asked acted in their own account: an answer moves Needs info on, a withdrawal closes it.
      const r = s.referrals.find((x) => x.liveId === str(a, "liveId"));
      if (!r) return "Not in the inbox";
      const event = str(a, "event");
      if (event === "answered") {
        r.activity.push({
          text: `Answered: ${optStr(a, "text") ?? "documents sent"}`,
          d: 0,
          min: nowMin(),
        });
        if (r.stage === "needs-info") {
          r.stage = "needs-review";
          r.activity.push({ text: "Moved to Needs review automatically", d: 0, min: nowMin() });
        }
        return "Answer recorded";
      }
      if (event === "withdrawn") {
        r.stage = "declined";
        r.activity.push({ text: "Withdrawn by the person who sent it", d: 0, min: nowMin() });
        return "Withdrawn";
      }
      throw new FlowError("Unknown referral event");
    }
    case "referral.offer": {
      const r = refOf(s, str(a, "id"));
      if (r.stage !== "ready" && r.stage !== "matched") {
        throw new FlowError("Accept this referral before offering it to a therapist");
      }
      const therapistId = str(a, "therapistId");
      const t = therapistOf(s, therapistId);
      if (!t) throw new FlowError("Choose a therapist");
      const asked = optStr(a, "discipline");
      const svc = asked
        ? r.services.find((x) => x.discipline === asked && x.decision === "accept")
        : serviceToMatch(r);
      if (!svc) throw new FlowError("Accept this service before offering it to a therapist");
      if (svc.therapistId)
        throw new FlowError(
          `${therapistOf(s, svc.therapistId)?.name ?? "A therapist"} already has ${r.first}'s ${SERVICE_NAME[svc.discipline]}`,
        );
      if (t.discipline !== svc.discipline)
        throw new FlowError(`${t.name} doesn't deliver ${SERVICE_NAME[svc.discipline]}`);
      const place = (PLACES as string[]).includes(optStr(a, "place") ?? "")
        ? (optStr(a, "place") as Place)
        : firstPlace(r);
      const visitType = VISIT_TYPES.find((x) => x === a.visitType) ?? "Assessment";
      const length =
        typeof a.length === "number" && a.length >= 15 && a.length <= 240
          ? a.length
          : FIRST_VISIT_MIN;
      const stop = personBlock(t, { program: r.program, child: r.age < 18, place, d: 1 });
      if (stop) throw new FlowError(`${t.name} can't be offered this patient: ${stop}`);
      const times = (a.times as { d: number; start: number }[]) ?? [];
      const chosen = typeof a.chosen === "number" ? a.chosen : 0;
      const wanted = times[chosen];
      if (!wanted) throw new FlowError("Choose a first-visit time");
      const busy = busyAt(s, therapistId, wanted, length, r.offer?.visitId);
      if (busy)
        throw new FlowError(
          `${t.name} already has a visit at ${clock(busy.start)} on ${dayShort(busy.d)}. Choose another time.`,
        );
      const answerByD = addBusinessDays(0, 1);
      const open = r.offer;
      if (open?.status === "accepted") {
        // Offers from before services were matched one by one covered the whole referral.
        if (!open.discipline)
          throw new FlowError(`${fullName(r)} already has a therapist and a first visit`);
        endOffer(r, "accepted");
      }
      if (open?.status === "waiting" || open?.status === "suggested") {
        // The time held for the last therapist is given back before another is asked.
        s.visits = s.visits.filter((v) => v.id !== open.visitId);
        endOffer(r, "withdrawn");
        notify(s, open.therapistId, "Offer withdrawn", `${fullName(r)} · no answer is needed`);
      }
      r.offer = {
        therapistId,
        times,
        chosen,
        note: optStr(a, "note") ?? "",
        sentD: 0,
        sentMin: nowMin(),
        answerByD,
        answerByMin: nowMin() - 5,
        status: "waiting",
        discipline: svc.discipline,
        length,
        place,
        visitType,
        sentBy: actor.name,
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
        length,
        type: visitType,
        place,
        suburb: r.suburb,
        status: "offer",
        closedOff: false,
        offerUntil: `${dayShort(answerByD)} ${clock(nowMin() - 5)}`,
      });
      r.offer.visitId = visit.id;
      const pt = patientOf(s, r.patientId);
      if (pt && !pt.therapistId) pt.status = "offered";
      r.activity.push({ text: `Offer sent to ${t.name}`, d: 0, min: nowMin() });
      notify(
        s,
        therapistId,
        "New patient offer",
        `${fullName(r)}, ${r.age} · answer by ${dayShort(answerByD)} ${clock(nowMin() - 5)}`,
      );
      s.doneToday += 1;
      return `Offer sent to ${firstName(t.name)}, who has 1 business day to answer.`;
    }
    case "offer.accept": {
      const r = refOf(s, str(a, "id"));
      const o = r.offer;
      if (!o) throw new FlowError("No offer");
      mine(actor, o.therapistId);
      if (o.status !== "waiting" && o.status !== "suggested")
        throw new FlowError("This offer has already been answered");
      const v = o.visitId ? s.visits.find((x) => x.id === o.visitId) : undefined;
      // Something else may have been booked since the offer was sent.
      const busy = v && busyAt(s, o.therapistId, v, v.length, v.id);
      if (busy)
        throw new FlowError(
          `You now have another visit at ${clock(busy.start)} on ${dayShort(busy.d)}. Decline this offer and ask admin for another time.`,
        );
      o.status = "accepted";
      if (v) {
        v.status = "booked";
        v.offerUntil = undefined;
        v.bookedBy = actor.name;
        v.bookedD = 0;
        v.label = `${v.type} · first visit`;
      }
      const pt = patientOf(s, r.patientId);
      if (pt) {
        // Their first therapist stays the main one; another service has its own visits.
        pt.therapistId ??= o.therapistId;
        pt.status = "active";
      }
      const t = therapistOf(s, o.therapistId);
      const svc = r.services.find((x) => x.discipline === (o.discipline ?? t?.discipline));
      if (svc) svc.therapistId = o.therapistId;
      if (o.discipline && unmatched(r).length) {
        r.stage = "ready";
        r.activity.push({
          text: `${unmatched(r)
            .map((x) => SERVICE_NAME[x.discipline])
            .join(" and ")} still needs a therapist`,
          d: 0,
          min: nowMin(),
        });
      }
      if (t) {
        t.room = Math.max(0, t.room - 1);
        t.caseload += 1;
      }
      r.activity.push({
        text: `${t?.name ?? "Therapist"} accepted · first visit booked`,
        d: 0,
        min: nowMin(),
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
      queueMessage(s, "booked", r);
      audit(
        s,
        actor,
        "Accepted offer",
        "healthy",
        `Referral ${r.id}`,
        fullName(r),
        v ? `First visit ${dayShort(v.d)} ${clock(v.start)}` : "",
      );
      return `${r.first} is booked and in My patients. Their account now shows your name and the time.`;
    }
    case "offer.decline": {
      const r = refOf(s, str(a, "id"));
      const reason = str(a, "reason");
      if (!reason.trim()) throw new FlowError("Give a reason");
      if (!r.offer) throw new FlowError("No offer");
      mine(actor, r.offer.therapistId);
      if (r.offer.status !== "waiting" && r.offer.status !== "suggested")
        throw new FlowError("This offer has already been answered");
      r.offer.status = "declined";
      r.offer.reply = reason;
      endOffer(r, "declined");
      r.stage = "ready";
      s.visits = s.visits.filter((v) => v.id !== r.offer?.visitId);
      const pt = patientOf(s, r.patientId);
      if (pt && !pt.therapistId) pt.status = "needs-therapist";
      r.activity.push({ text: `Offer declined: ${reason}. Back with admin.`, d: 0, min: nowMin() });
      notify(s, "admin", "Offer declined", `${fullName(r)}: ${reason}`);
      return "Declined. The offer went back to admin.";
    }
    case "offer.reply": {
      const r = refOf(s, str(a, "id"));
      if (!r.offer) throw new FlowError("No offer");
      mine(actor, r.offer.therapistId);
      const text = str(a, "text");
      if (r.offer.status !== "waiting" && r.offer.status !== "suggested")
        throw new FlowError("This offer has already been answered");
      r.offer.status = "suggested";
      r.offer.reply = text;
      r.activity.push({ text: `${actor.name}: ${text}`, d: 0, min: nowMin() });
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
      const failed = bookingChecks(s, input).filter(
        (c) => !c.ok && !(c.warn && bool(a, "outsideRegion")),
      );
      if (failed.length) throw new FlowError(failed.map((c) => c.label).join(" · "));
      const repeats = Math.max(
        1,
        Math.min(Number(a.repeats ?? 1), pt.dva ? pt.dva.total - pt.dva.used : 12),
      );
      const step = Number(a.every ?? 7);
      const made: Visit[] = [];
      const who = must(therapistOf(s, input.therapistId), "therapist");
      let d = input.d - step;
      for (let i = 0; i < repeats; i += 1) {
        // A repeat never lands on a holiday, closure, day off or another visit: it takes the next turn.
        for (let tries = 0; tries < 8; tries += 1) {
          d += step;
          if (i === 0 || isFree(s, who, d, input.start, input.length)) break;
        }
        const n = pt.dva ? pt.dva.used + 1 : undefined;
        made.push(
          newVisit(s, {
            patient: pt.name,
            patientId,
            program: pt.program,
            therapistId: input.therapistId,
            d,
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
      const fromBooking = optStr(a, "bookingId");
      if (fromBooking) bookedFrom(s, fromBooking, first, made.length);
      const t = therapistOf(s, input.therapistId);
      if (bool(a, "tellTherapist")) {
        notify(
          s,
          input.therapistId,
          "New visit booked",
          `${pt.name} · ${dayShort(first.d)} ${clock(first.start)}${optStr(a, "note") ? ` · ${optStr(a, "note")}` : ""}`,
        );
      }
      // Someone who asked for this visit always hears that it is booked.
      if (bool(a, "textFamily") || fromBooking)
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
          c.doneD = 0;
          c.outcome = `Booked ${dayShort(first.d)} ${clock(first.start)}`;
          releaseHeld(s, c);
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
      }).filter(
        (c) =>
          !c.ok &&
          c.id !== "consent" &&
          c.id !== "sameDay" &&
          !(c.warn && (therapistId === v.therapistId || bool(a, "outsideRegion"))),
      );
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
        change.doneD = 0;
        change.outcome = `Moved to ${dayShort(d)} ${clock(start)}`;
        releaseHeld(s, change);
      }
      s.doneToday += 1;
      return `${v.patient} moved to ${dayShort(d)} ${clock(start)}`;
    }
    case "visit.changeTherapist": {
      const v = visitOf(s, str(a, "visitId"));
      const t = therapistOf(s, str(a, "therapistId"));
      if (!t) throw new FlowError("Choose a therapist");
      const stop =
        personBlock(t, {
          program: v.program,
          child: isChildVisit(s, v),
          place: v.place,
          d: v.d,
        }) ?? outsideHours(s, t, v.d, v.start, v.length);
      if (stop) throw new FlowError(`${t.name} can't take this visit: ${stop}`);
      if (!isFree(s, t, v.d, v.start, v.length, v.id))
        throw new FlowError(`${t.name} already has a visit around that time`);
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
      if (v.patientId)
        notify(
          s,
          v.patientId,
          "Your visit is with someone else",
          `${dayShort(v.d)} ${clock(v.start)} · now with ${t.name}`,
        );
      return `${v.patient} is now with ${t.name}`;
    }
    case "visit.cancel": {
      const v = visitOf(s, str(a, "visitId"));
      const reason = str(a, "reason");
      v.status = "cancelled";
      v.closedOff = true;
      closeChangesFor(s, v.id);
      if (v.patientId)
        notify(s, v.patientId, "Visit cancelled", `${dayShort(v.d)} ${clock(v.start)}`);
      missedCase(s, v, "cancelled", reason, actor.name);
      notify(
        s,
        v.therapistId,
        "Visit cancelled",
        `${v.patient} · ${dayShort(v.d)} ${clock(v.start)}`,
      );
      return `Cancelled. It's in Cancelled and did not attend.`;
    }
    case "system.visitMissed": {
      // Recorded on the therapist's side; the follow-up still belongs to admin.
      const v = visitOf(s, str(a, "visitId"));
      const what = str(a, "what") === "dna" ? "dna" : "cancelled";
      v.status = what;
      v.closedOff = true;
      closeChangesFor(s, v.id);
      s.closeOff = s.closeOff.filter((c) => c.id !== closeOffId(v.id));
      missedCase(s, v, what, str(a, "reason"), actor.name);
      return "Recorded";
    }
    case "visit.resend": {
      const v = visitOf(s, str(a, "visitId"));
      if (!v.patientId) throw new FlowError("This visit has no patient record yet");
      notify(
        s,
        v.patientId,
        "Your service agreement is waiting",
        "Please read and sign it before the second visit. It's in Care, under Documents.",
      );
      return `${patientOf(s, v.patientId)?.contact.name ?? "The family"} was reminded in the app`;
    }
    case "visit.message": {
      const v = visitOf(s, str(a, "visitId"));
      if (!v.patientId) throw new FlowError("This visit has no patient record yet");
      notify(s, v.patientId, "Message from Medisense", str(a, "text"));
      return "Message sent in the app";
    }
    case "visit.closeOff": {
      const v = visitOf(s, str(a, "visitId"));
      if (actor.role === "admin") throw new FlowError("Only the therapist can close off a visit");
      mine(actor, v.therapistId);
      v.closedOff = true;
      const outcome = optStr(a, "outcome") ?? "attended";
      if (outcome === "dna" && v.status !== "dna") {
        v.status = "dna";
        missedCase(s, v, "dna", optStr(a, "reason") ?? "nobody was there", actor.name);
      }
      s.closeOff = s.closeOff.filter((c) => c.id !== closeOffId(v.id));
      return "Closed off";
    }
    case "closeoff.done": {
      if (actor.role === "admin") throw new FlowError("Only the therapist can close off a visit");
      const id = str(a, "id");
      mine(actor, s.closeOff.find((c) => c.id === id)?.therapistId);
      s.closeOff = s.closeOff.filter((c) => c.id !== id);
      const visit = s.visits.find((v) => closeOffId(v.id) === id);
      if (visit) Object.assign(visit, { status: "done", closedOff: true });
      return "Closed off";
    }

    /* Change requests. */
    case "change.create": {
      const kind = str(a, "kind") as ChangeKind;
      const visitId = optStr(a, "visitId");
      const v = visitId ? s.visits.find((x) => x.id === visitId) : undefined;
      if (v) mine(actor, v.therapistId);
      if (
        v &&
        s.changes.some((c) => c.visitId === v.id && (c.status === "new" || c.status === "waiting"))
      )
        throw new FlowError("There's already a request open for this visit");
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
      const therapistId = t?.id ?? v?.therapistId ?? pt?.therapistId ?? "";
      const id = uid("CR");
      s.changes.unshift({
        id,
        patientId: pt?.id,
        patient: pt?.name ?? v?.patient ?? "Patient",
        program: pt?.program ?? v?.program ?? "NDIS",
        discipline: t?.discipline ?? pt?.discipline ?? "OT",
        therapistId,
        kind,
        summary: label[kind],
        detail: v
          ? `${dayShort(v.d)} ${clock(v.start)} ${v.place.toLowerCase()} visit · ${words.slice(0, 40)}`
          : words.slice(0, 60),
        from: {
          name: optStr(a, "fromName") ?? actor.name,
          relation:
            optStr(a, "fromRelation") ??
            (actor.role === "therapist"
              ? "therapist"
              : pt && actor.name === pt.name
                ? "patient"
                : (pt?.contact.relation ?? "family")),
          via: optStr(a, "via") ?? (actor.role === "therapist" ? "Therapist" : "Patient app"),
        },
        words,
        receivedD: 0,
        receivedMin: nowMin(),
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
            : suggestSlots(s, therapistId, (v?.d ?? 0) + 1, v?.length ?? 60, v?.start ?? 15 * 60),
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
          forChange: c.id,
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
        c.doneD = 0;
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
      const next = therapistOf(s, optStr(a, "therapistId") ?? v?.therapistId ?? c.therapistId);
      if (next && v) {
        const stop =
          outsideHours(s, next, o.d, o.start, v.length) ??
          personBlock(next, {
            program: v.program,
            child: isChildVisit(s, v),
            place: c.kind === "telehealth" ? "Telehealth" : v.place,
            d: o.d,
          });
        if (stop) throw new FlowError(`${next.name} can't take this visit: ${stop}`);
      }
      releaseHeld(s, c);
      if (v) {
        v.d = o.d;
        v.start = o.start;
        v.changeRequested = false;
        if (c.kind === "telehealth") v.place = "Telehealth";
        if (c.kind === "location") v.place = "Home";
        if (next) v.therapistId = next.id;
      }
      c.status = "done";
      c.doneD = 0;
      c.outcome = `Moved to ${dayShort(o.d)} ${clock(o.start)}${v && v.therapistId !== c.therapistId ? ` with ${therapistOf(s, v.therapistId)?.name ?? ""}` : ""}`;
      notify(s, c.therapistId, "Visit changed", `${c.patient} · ${c.outcome}`);
      if (c.patientId) notify(s, c.patientId, "Your visit changed", c.outcome);
      s.doneToday += 1;
      return `${c.patient}: ${c.outcome}. ${firstName(therapistOf(s, c.therapistId)?.name ?? "The therapist")} is told.`;
    }
    case "change.pick": {
      const c = s.changes.find((x) => x.id === str(a, "id"));
      if (!c) throw new FlowError("Request not found");
      if (c.status !== "waiting") throw new FlowError("This request has already been answered");
      if (!c.offered?.includes(num(a, "option")))
        throw new FlowError("Choose one of the times we offered");
      return applyAction(s, { type: "change.book", id: c.id, option: num(a, "option") }, actor);
    }
    case "change.decline": {
      const c = s.changes.find((x) => x.id === str(a, "id"));
      if (!c) throw new FlowError("Request not found");
      c.status = "declined";
      c.doneD = 0;
      c.outcome = optStr(a, "reason") ?? "Declined";
      releaseHeld(s, c);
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
        task(s, `Review ${m.patient} (on hold)`, actor.name, until, m.id);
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
      i.holder = `Escalated to ${leadOf(s)}`;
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
      return `Escalated to ${leadOf(s)}`;
    }
    case "incident.remind": {
      const i = s.incidents.find((x) => x.id === str(a, "id"));
      if (!i) throw new FlowError("Not found");
      notify(s, "lead", "Reminder", `${i.patient}: ${i.title}`);
      return "Reminder sent to the clinical lead";
    }
    case "incident.decide": {
      if (!actor.canTriage) throw new FlowError("Only the clinical lead can decide this");
      const i = s.incidents.find((x) => x.id === str(a, "id"));
      if (!i) throw new FlowError("Not found");
      const reportable = str(a, "reportable") === "yes" ? "yes" : "no";
      i.reportable = reportable;
      i.reportableNote = `${reportable === "yes" ? "NDIS to be notified" : "Decided"} · ${actor.name} · ${dayShort(0)}`;
      i.holder = actor.name;
      // A reportable one stays open until someone records that the NDIS was notified.
      i.status = reportable === "yes" ? "open" : "closed";
      audit(
        s,
        actor,
        reportable === "yes" ? "NDIS reportable" : "Closed",
        reportable === "yes" ? "over" : "healthy",
        `Incident report ${i.id}`,
        i.patient,
        str(a, "note"),
      );
      s.doneToday += 1;
      return reportable === "yes"
        ? "Recorded as reportable. Notify the NDIS Commission within 24 hours."
        : "Recorded as not reportable and closed";
    }
    case "incident.notified": {
      if (!actor.canTriage) throw new FlowError("Only the clinical lead can record this");
      const i = s.incidents.find((x) => x.id === str(a, "id"));
      if (!i || i.reportable !== "yes") throw new FlowError("Not found");
      i.status = "closed";
      i.reportableNote = `NDIS notified · ${actor.name} · ${dayShort(0)}`;
      audit(
        s,
        actor,
        "NDIS notified",
        "healthy",
        `Incident report ${i.id}`,
        i.patient,
        str(a, "note"),
      );
      s.doneToday += 1;
      return "Recorded and closed";
    }
    case "clinical.remind":
    case "clinical.escalate":
    case "clinical.reassign": {
      const id = str(a, "therapistId");
      const load = s.clinical.find((x) => x.therapistId === id);
      const t = therapistOf(s, id);
      if (a.type === "clinical.remind") {
        if (load) load.reminded = `Reminded ${dayShort(0)}`;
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
        return `Escalated to ${leadOf(s)}`;
      }
      const to = therapistOf(s, str(a, "to"));
      if (load && to) {
        const moved = load.items.filter((x) => x.kind === "task");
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
      const remind = optStr(a, "therapistId");
      if (kind === "remind" && remind) notify(s, remind, "Reminder from admin", detail);
      return kind === "export"
        ? "Export ready · recorded in the audit log"
        : kind === "send"
          ? "Sent · recorded in the audit log"
          : "Reminder sent";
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
    case "task.assign":
    case "task.done": {
      const t = s.tasks.find((x) => x.id === str(a, "id"));
      if (!t) throw new FlowError("Task not found");
      if (a.type === "task.done") {
        t.done = true;
        s.doneToday += 1;
        audit(s, actor, "Task done", "healthy", t.id, t.patient ?? "", t.title);
        return `Done: ${t.title}`;
      }
      const owner = str(a, "owner");
      if (!adminsOf(s).includes(owner)) throw new FlowError("Choose an owner");
      t.owner = owner;
      audit(s, actor, "Task assigned", "neutral", t.id, t.patient ?? "", `${t.title} · ${owner}`);
      return `${owner} now owns “${t.title}”`;
    }
    case "visit.started": {
      const v = visitOf(s, str(a, "visitId"));
      if (v.status !== "booked" || v.d !== 0) throw new FlowError("This visit can't be started");
      v.startedMin = nowMin();
      audit(s, actor, "Visit started", "available", v.ref, v.patient, "Marked by admin");
      return `${v.patient}'s visit is marked as started`;
    }
    case "visit.askStart": {
      const v = visitOf(s, str(a, "visitId"));
      s.notices.unshift({
        id: uid("N"),
        to: v.therapistId,
        title: "Has this visit started?",
        body: `${v.patient} · ${clock(v.start)} · please start it in the portal or call the office`,
        d: 0,
        min: nowMin(),
        about: v.id,
      });
      return `Message sent to ${therapistOf(s, v.therapistId)?.name ?? "the therapist"}`;
    }
    case "notice.read": {
      const to = str(a, "to");
      s.notices = s.notices.map((n) => (n.to === to ? { ...n, read: true } : n));
      return "";
    }
    default:
      return (
        applyPortalAction(s, a, actor) ??
        applyIntakeAction(s, a, actor, applyAction) ??
        applyPeopleAction(s, a, actor)
      );
  }
}
