import "server-only";
import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { supportCatalogue, type Support } from "@/lib/live/catalogue";
import { addPatientSchema, type AddPatientInput } from "@/lib/live/intake";
import type { QuickBookOptionsDto } from "@/lib/live/quick-book";
import { collections } from "./db";
import { addPatientAndBook } from "./intake";
import { UserFacingError } from "./http";
import { isVerified, openSlots } from "./matching";
import type { ClientDoc, TherapistDoc, UserDoc } from "./models";
import { ensureStaff } from "./staff";

/** The service a quick booking asks for: the clinician's own treatment service. */
function supportFor(t: TherapistDoc): Support {
  return (
    supportCatalogue.find((s) => s.discipline === t.discipline && s.kind === "treatment")?.name ??
    "Other"
  );
}

/** A patient's services that already have their own clinician: the ones a visit can be booked for. */
const bookableNeeds = (c: Pick<ClientDoc, "needs" | "discharged">) =>
  c.discharged ? [] : c.needs.filter((n) => n.therapistId && n.status !== "completed");

/**
 * Clinicians with their next real free times. For someone new, every active clinician; for an
 * existing patient, only the clinicians already assigned to them, so matching rules stay in force.
 */
export async function quickBookOptions(clientId?: string | null): Promise<QuickBookOptionsDto> {
  const { therapists, appointments, clients, db } = await collections();
  const client = clientId ? await clients.findOne({ _id: new ObjectId(clientId) }) : null;
  if (clientId && !client) throw new UserFacingError("Patient not found.", 404);
  const own = client
    ? bookableNeeds(client).flatMap((n) => (n.therapistId ? [n.therapistId] : []))
    : null;
  const active = await Promise.all(
    (await therapists.find({ active: { $ne: false } }).toArray()).map((t) => ensureStaff(db, t)),
  );
  const team = active
    .filter((t) => isVerified(t))
    .filter((t) => !own || own.some((id) => id.equals(t._id)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const held = await appointments.find({ holdsSlot: true, start: { $gte: new Date() } }).toArray();
  const patients = clientId
    ? []
    : (
        await clients
          .find(
            {},
            { projection: { name: 1, mrn: 1, phone: 1, suburb: 1, needs: 1, discharged: 1 } },
          )
          .toArray()
      )
        .filter((c) => bookableNeeds(c).length > 0)
        .map((c) => ({
          id: c._id.toHexString(),
          name: c.name,
          mrn: c.mrn ?? null,
          suburb: c.suburb,
          phone: c.phone ?? null,
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
  return {
    patients,
    clinicians: team.map((t) => {
      const mine = held.filter((a) => a.therapistId.equals(t._id));
      return {
        id: t._id.toHexString(),
        name: t.name,
        discipline: t.discipline,
        region: t.region,
        support: supportFor(t),
        slots: openSlots(t, mine, { limit: 6, perDay: 2 }).map((d) => d.toISOString()),
      };
    }),
  };
}

export const quickBookSchema = z
  .object({
    /** An existing patient; without it, name and phone open a provisional record. */
    clientId: z
      .string()
      .regex(/^[a-f0-9]{24}$/)
      .optional(),
    name: z.string().trim().max(80).default(""),
    phone: z
      .string()
      .trim()
      .max(20)
      .regex(/^[0-9 +()-]*$/, "Use digits only")
      .default(""),
    therapistId: z.string().regex(/^[a-f0-9]{24}$/),
    start: z.iso.datetime(),
    telehealth: z.boolean(),
    note: z.string().trim().max(300).default(""),
  })
  .superRefine((v, ctx) => {
    if (v.clientId) return;
    if (v.name.length < 2) {
      ctx.addIssue({ code: "custom", path: ["name"], message: "Enter their name" });
    }
    if (v.phone.replace(/\D/g, "").length < 8) {
      ctx.addIssue({ code: "custom", path: ["phone"], message: "Enter a phone number" });
    }
  });

/** The quick request in the shape every booking takes, so one set of rules applies. */
export function quickBookInput(
  input: z.infer<typeof quickBookSchema>,
  t: Pick<TherapistDoc, "discipline" | "sessionMinutes">,
  client: Pick<ClientDoc, "name" | "phone" | "email" | "dateOfBirth"> | null,
  idempotencyKey: string,
): AddPatientInput {
  const name = (client?.name ?? input.name).trim().split(/\s+/);
  const reason =
    input.note || (client ? "Booked by phone" : "Booked by phone. Details to complete at intake");
  return {
    mode: client ? "existing" : "new",
    ...(input.clientId ? { clientId: input.clientId } : {}),
    idempotencyKey,
    core: {
      urgency: "routine",
      urgencyNote: "",
      firstName: name[0] ?? "",
      // One name only: the family name is confirmed at intake, like the rest of the record.
      lastName: name.slice(1).join(" ") || "(to confirm)",
      dateOfBirth: client?.dateOfBirth ?? "",
      dobSkipReason: client?.dateOfBirth ? "" : "Booked by phone",
      phone: (client?.phone || input.phone).replace(/\s+/g, " "),
      email: client?.email ?? "",
      contactMethod: "Phone",
      caller: "patient",
      discipline: t.discipline,
      visitPurpose: client ? "follow-up" : "first-visit",
      setting: input.telehealth ? "telehealth" : "home",
      therapistId: input.therapistId,
      start: input.start,
      minutes: t.sessionMinutes,
      reason: reason.slice(0, 300),
      place: { name: "", address: "" },
    },
    sections: {},
    notApplicable: {},
    duplicateNote: "",
  };
}

/**
 * Books from a name and phone, or for an existing patient, through the same path as the Add patient
 * form: the same intake rules, slot protection and pending intake. A home visit still needs the
 * address, which the full form collects.
 */
export async function quickBook(admin: UserDoc, input: z.infer<typeof quickBookSchema>) {
  const db = await collections();
  const t = await db.therapists.findOne({ _id: new ObjectId(input.therapistId) });
  if (!t || t.active === false) throw new UserFacingError("Choose a clinician who's working.", 409);
  const client = input.clientId
    ? await db.clients.findOne(
        { _id: new ObjectId(input.clientId) },
        { projection: { name: 1, phone: 1, email: 1, dateOfBirth: 1 } },
      )
    : null;
  if (input.clientId && !client) throw new UserFacingError("Patient not found.", 404);
  const parsed = addPatientSchema.safeParse(quickBookInput(input, t, client, randomUUID()));
  if (!parsed.success) {
    throw new UserFacingError(parsed.error.issues[0]?.message ?? "Check the booking details.", 400);
  }
  const r = await addPatientAndBook(admin, parsed.data, false, { emailOptional: true });
  return { ref: r.ref, mrn: r.mrn, clientId: r.clientId, summary: r.summary };
}
