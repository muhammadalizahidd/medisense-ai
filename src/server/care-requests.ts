import "server-only";
import { ObjectId } from "mongodb";
import {
  careRequestSchema,
  contactRoleOf,
  isOpenRequest,
  parseCareRequest,
  requestStatus,
  type Account,
  type CareRequestDto,
  type CareRequestsDto,
  type CareRequestStart,
  type RequestKind,
} from "@/lib/live/care-request";
import { emptyReferral, type ReferralInput } from "@/lib/live/referral";
import { collections } from "./db";
import { managesFamily, mustBeMain, ownRecordId } from "./family";
import { UserFacingError } from "./http";
import { publish } from "./live";
import type { ClientDoc, ReferralDoc, UserDoc } from "./models";
import { answerInfo, submitReferral, withdrawReferral, type IncomingFile } from "./referrals";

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
  const r = emptyReferral();
  const address = own?.profile?.address;
  // Family usually shares the home and the phone of whoever manages their care.
  if (own || kind === "family") {
    r.participant.phone = account.phone;
    r.participant.address = {
      street: address?.street ?? "",
      suburb: address?.suburb ?? "",
      state: "QLD",
      postcode: address?.postcode ?? "",
    };
  }
  let fixed = false;
  if (kind === "self") {
    const parts = (own?.name ?? user.name).trim().split(/\s+/);
    Object.assign(r.participant, {
      firstName: parts.slice(0, -1).join(" ") || (parts[0] ?? ""),
      lastName: parts.length > 1 ? (parts.at(-1) ?? "") : "",
      dateOfBirth: own?.dateOfBirth ?? user.dateOfBirth ?? "",
      phone: account.phone,
      email: account.email,
    });
    if (own) {
      const f = own.fundingDetails;
      r.funding.source = own.funding;
      r.funding.ndisNumber = f?.ndisNumber ?? "";
      r.funding.planEndDate = f?.planEndDate ?? "";
      if (
        f?.planType === "Plan Managed" ||
        f?.planType === "Self-Managed" ||
        f?.planType === "Agency Managed"
      )
        r.funding.planType = f.planType;
      fixed = !!own.dateOfBirth && parts.length > 1;
    }
  } else {
    const contact = {
      role: contactRoleOf("Parent or guardian"),
      name: account.name,
      email: account.email,
      phone: account.phone,
    };
    r.signatory = contact;
    r.booking = { ...r.booking, ...contact };
  }
  const start: CareRequestStart = {
    kind,
    previousId: null,
    relationship: "Parent or guardian",
    referral: r,
    account,
    fixed,
  };
  if (!previousId) return start;
  const before = await ownRequest(user, previousId);
  if ((before.origin === "family") !== (kind === "family")) return start;
  const { firstName, lastName, dateOfBirth } = r.participant;
  return {
    ...start,
    previousId,
    relationship: before.relationship ?? start.relationship,
    referral: {
      ...r,
      ...before.data,
      participant: {
        ...before.data.participant,
        ...(fixed ? { firstName, lastName, dateOfBirth } : {}),
      },
      // Agreement is given again for each request.
      consent: r.consent,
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

export async function submitCareRequest(user: UserDoc, raw: unknown, files: IncomingFile[] = []) {
  const sent = careRequestSchema.parse(raw);
  const typed = (raw as { referral?: ReferralInput }).referral;
  if (!typed?.participant) throw new UserFacingError("The request couldn't be read.");
  const own = await ownClient(user);
  const account = accountOf(user, own);
  if (sent.for === "family") await mustBeMain(user);
  const start = own && sent.for === "self" ? await requestStart(user, "self", null) : null;
  // A patient asks for themselves: who they are comes from their record, not from the form.
  if (start?.fixed) {
    const { firstName, lastName, dateOfBirth } = start.referral.participant;
    Object.assign(typed.participant, { firstName, lastName, dateOfBirth });
  }
  const checked = parseCareRequest({ ...sent, referral: typed }, account);
  if (!checked.success)
    throw new UserFacingError(checked.error.issues[0]?.message ?? "Check your answers.");
  const referral = checked.data;

  return oneAtATime(user, async () => {
    const rows = await mine(user);
    const open = rows.filter((r) => isOpenRequest(statusOf(r)));
    const f = referral.participant;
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

    const saved = await submitReferral(
      referral,
      files,
      null,
      sent.for === "self" ? own : null,
      null,
      {
        origin: sent.for,
        requestedBy: { userId: user._id, name: user.name, email: user.email },
        previousId: before?._id ?? null,
        ...(sent.for === "family" ? { relationship: sent.relationship } : {}),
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
