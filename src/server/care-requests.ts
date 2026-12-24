import "server-only";
import { ObjectId } from "mongodb";
import {
  careRequestErrors,
  careRequestSchema,
  isOpenRequest,
  referralFromCareRequest,
  requestStatus,
  withAccount,
  type Account,
  type CareRequestDto,
  type CareRequestsDto,
  type CareRequestStart,
  type RequestKind,
} from "@/lib/live/care-request";
import { blankIntakeForm, formFunding } from "@/lib/live/intake-form";
import { todayInput } from "@/lib/live/time";
import { collections } from "./db";
import { managesFamily, mustBeMain, ownRecordId } from "./family";
import { UserFacingError } from "./http";
import { publish } from "./live";
import type { ClientDoc, ReferralDoc, UserDoc } from "./models";
import { answerInfo, submitReferral, withdrawReferral } from "./referrals";

/*
 * Requests made from a person's own account (docs/patient-access-plan.md, 4). An account reads and
 * changes only the requests it sent itself.
 */

const MAX_OPEN_FAMILY = 5;

async function ownClient(user: UserDoc): Promise<ClientDoc | null> {
  const id = ownRecordId(user);
  return id ? (await collections()).clients.findOne({ _id: id }) : null;
}

const accountOf = (user: UserDoc, own: ClientDoc | null): Account => ({
  name: user.name,
  email: user.email,
  phone: user.phone || own?.phone || "",
});

const statusOf = (r: ReferralDoc) => requestStatus(r.status, !!r.owner);
const nameOf = (r: ReferralDoc) =>
  `${r.data.participant.firstName} ${r.data.participant.lastName}`.trim();
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const mine = async (user: UserDoc) =>
  (await collections()).referrals
    .find({ "requestedBy.userId": user._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();

function dto(r: ReferralDoc, all: ReferralDoc[]): CareRequestDto {
  const status = statusOf(r);
  const followed = all.some((x) => x.previousId?.equals(r._id) && statusOf(x) !== "Withdrawn");
  return {
    id: r._id.toHexString(),
    reference: r.reference,
    kind: r.origin === "family" ? "family" : "self",
    name: nameOf(r),
    relationship: r.relationship ?? "",
    services: r.data.supports.map((s) => s.support),
    sentAt: r.createdAt.toISOString(),
    status,
    message:
      status === "Declined"
        ? (r.outcome?.reason ?? "")
        : status === "Information needed"
          ? (r.infoRequests.find((q) => !q.answeredAt)?.message ?? "")
          : "",
    canRepeat: (status === "Declined" || status === "Withdrawn") && !followed,
    canWithdraw: isOpenRequest(status),
  };
}

export async function careRequests(user: UserDoc): Promise<CareRequestsDto> {
  const [rows, own, canAddFamily] = await Promise.all([
    mine(user),
    ownClient(user),
    managesFamily(user),
  ]);
  const requests = rows.map((r) => dto(r, rows));
  return {
    requests,
    isPatient: !!own,
    canAddFamily,
    selfOpen: requests.some((r) => r.kind === "self" && isOpenRequest(r.status)),
  };
}

/** One of this account's own requests, or a clear error that says nothing about other people's. */
async function ownRequest(user: UserDoc, id: string) {
  const { referrals } = await collections();
  const row = ObjectId.isValid(id)
    ? await referrals.findOne({ _id: new ObjectId(id), "requestedBy.userId": user._id })
    : null;
  if (!row) throw new UserFacingError("Request not found.", 404);
  return row;
}

/** The answers a new request opens with: the declined one's, or what the account already holds. */
export async function requestStart(
  user: UserDoc,
  kind: RequestKind,
  previousId: string | null,
): Promise<CareRequestStart> {
  const own = await ownClient(user);
  const account = accountOf(user, own);
  const form = blankIntakeForm();
  const ndis: CareRequestStart["request"]["ndis"] = { number: "", planType: "", planEndDate: "" };
  const referrer: CareRequestStart["request"]["referrer"] = {
    role: "Participant",
    name: account.name,
    phone: account.phone,
    email: account.email,
    organisation: "",
  };
  const start: CareRequestStart = {
    kind,
    previousId: null,
    relationship: "Parent or guardian",
    risk: "",
    request: { referrer, form, ndis },
    fixed: false,
  };
  const address = own?.profile?.address;
  if (own || kind === "family") {
    form.mobile = account.phone;
    form.street = address?.street ?? "";
    form.suburb = address?.suburb ?? "";
    form.postcode = address?.postcode ?? "";
  }
  if (kind === "self") {
    const parts = (own?.name ?? user.name).trim().split(/\s+/);
    form.firstName = parts.slice(0, -1).join(" ") || (parts[0] ?? "");
    form.lastName = parts.length > 1 ? (parts.at(-1) ?? "") : "";
    form.dateOfBirth = own?.dateOfBirth ?? user.dateOfBirth ?? "";
    form.mobile = account.phone;
    form.email = account.email;
    if (own) {
      const f = own.fundingDetails;
      form.funding = formFunding.find((x) => x === own.funding) ?? "";
      ndis.number = f?.ndisNumber ?? "";
      ndis.planEndDate = f?.planEndDate ?? "";
      ndis.planType =
        f?.planType === "Plan Managed" ||
        f?.planType === "Self-Managed" ||
        f?.planType === "Agency Managed"
          ? f.planType
          : "";
      start.fixed = !!own.dateOfBirth && parts.length > 1;
    }
  }
  if (!previousId) return start;
  const before = await ownRequest(user, previousId);
  if (!before.request || (before.origin === "family") !== (kind === "family")) return start;
  const typed = before.request.request;
  return {
    ...start,
    previousId,
    relationship: before.request.relationship,
    risk: before.request.risk,
    request: {
      ...typed,
      // Agreement is given again for each request.
      form: {
        ...typed.form,
        consentCare: false,
        consentShare: false,
        ...(start.fixed
          ? {
              firstName: form.firstName,
              lastName: form.lastName,
              dateOfBirth: form.dateOfBirth,
            }
          : {}),
      },
    },
  };
}

/** Stops two taps on Send becoming two requests. It clears itself if the server stops midway. */
async function oneAtATime<T>(user: UserDoc, run: () => Promise<T>) {
  const { users } = await collections();
  const now = new Date();
  const held = await users.updateOne(
    {
      _id: user._id,
      $or: [{ requestingUntil: { $exists: false } }, { requestingUntil: { $lte: now } }],
    },
    { $set: { requestingUntil: new Date(now.getTime() + 20_000) } },
  );
  if (held.matchedCount !== 1)
    throw new UserFacingError("Your last request is still being sent. Wait a moment.", 409);
  try {
    return await run();
  } finally {
    await users.updateOne({ _id: user._id }, { $unset: { requestingUntil: "" } });
  }
}

export async function submitCareRequest(user: UserDoc, raw: unknown) {
  const sent = careRequestSchema.parse(raw);
  const own = await ownClient(user);
  const account = accountOf(user, own);
  if (sent.for === "family") await mustBeMain(user);
  const today = todayInput();
  const start = own && sent.for === "self" ? await requestStart(user, "self", null) : null;
  // A patient asks for themselves: who they are comes from their record, not from the form.
  if (start?.fixed) {
    const { firstName, lastName, dateOfBirth } = start.request.form;
    Object.assign(sent.request.form, { firstName, lastName, dateOfBirth });
  }
  const problem = Object.values(careRequestErrors(sent, account, today, new Date()))[0];
  if (problem) throw new UserFacingError(problem);

  return oneAtATime(user, async () => {
    const rows = await mine(user);
    const open = rows.filter((r) => isOpenRequest(statusOf(r)));
    const f = sent.request.form;
    const name = `${f.firstName} ${f.lastName}`;
    if (sent.for === "self") {
      if (open.some((r) => r.origin === "self"))
        throw new UserFacingError(
          "Your last request is still being reviewed. You can follow it in My requests.",
          409,
        );
    } else {
      const family = open.filter((r) => r.origin === "family");
      if (family.length >= MAX_OPEN_FAMILY)
        throw new UserFacingError(
          `You have ${MAX_OPEN_FAMILY} requests waiting. We'll review those first.`,
          409,
        );
      if (
        family.some(
          (r) => same(nameOf(r), name) && r.data.participant.dateOfBirth === f.dateOfBirth,
        )
      )
        throw new UserFacingError(`You've already sent a request for ${f.firstName}.`, 409);
      const myDob = own?.dateOfBirth ?? user.dateOfBirth;
      if (same(own?.name ?? user.name, name) && (!myDob || myDob === f.dateOfBirth))
        throw new UserFacingError("That's you. Use Request therapy for yourself instead.");
    }
    const before = sent.previousId ? await ownRequest(user, sent.previousId) : null;
    if (before && (before.origin !== sent.for || !dto(before, rows).canRepeat))
      throw new UserFacingError("That request can't be sent again.", 409);

    const kept = { ...sent, request: withAccount(sent, account) };
    const saved = await submitReferral(
      referralFromCareRequest(sent, account, today),
      [],
      null,
      sent.for === "self" ? own : null,
      null,
      {
        origin: sent.for,
        requestedBy: { userId: user._id, name: user.name, email: user.email },
        previousId: before?._id ?? null,
        ...(sent.for === "family" ? { relationship: sent.relationship } : {}),
        request: { relationship: kept.relationship, risk: kept.risk, request: kept.request },
      },
    );
    // Every screen this person has open shows the new request.
    await publish([user._id], "care", {});
    return { id: saved.id, reference: saved.reference };
  });
}

/** Answer what Medisense asked, or take the request back. */
export async function changeCareRequest(
  user: UserDoc,
  id: string,
  change: { type: "answer"; text: string } | { type: "withdraw" },
) {
  const row = await ownRequest(user, id);
  if (change.type === "answer") {
    await answerInfo(row, change.text, []);
    return { message: "Sent. We'll carry on with your request." };
  }
  if (!isOpenRequest(statusOf(row)))
    throw new UserFacingError("This request has already been decided.", 409);
  await withdrawReferral(row, "Taken back by the person who sent it");
  return { message: "Request withdrawn." };
}
