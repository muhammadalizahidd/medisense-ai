import "server-only";
import type { ObjectId } from "mongodb";
import { identityMatchReasons, type IdentityProbe } from "@/lib/live/duplicates";
import { testPatients } from "@/lib/live/test-patients";
import { collections } from "./db";

export type PatientDuplicate = { kind: "patient"; id: string; name: string; why: string };

/**
 * The test patients still free to use: any that matches a patient on record (by the same rule as
 * the duplicate check) has been added already and drops out of the list.
 */
export async function unusedTestPatients(): Promise<string[]> {
  const { clients } = await collections();
  const onRecord = await clients
    .find({}, { projection: { name: 1, email: 1, phone: 1, dateOfBirth: 1 } })
    .toArray();
  return testPatients
    .filter((t) => {
      const probe = {
        firstName: t.firstName,
        lastName: t.lastName,
        dateOfBirth: t.dateOfBirth,
        email: t.email,
        phone: t.mobile,
      };
      return !onRecord.some((c) => identityMatchReasons(probe, c).length > 0);
    })
    .map((t) => t.id);
}

/** Patients who might be the person typed in. A person always decides. */
export async function findPatientDuplicates(
  probe: IdentityProbe,
  except?: ObjectId,
): Promise<PatientDuplicate[]> {
  const { clients } = await collections();
  const out: PatientDuplicate[] = [];
  for (const c of await clients
    .find({}, { projection: { name: 1, email: 1, phone: 1, dateOfBirth: 1 } })
    .toArray()) {
    if (except?.equals(c._id)) continue;
    const why = identityMatchReasons(probe, c);
    if (why.length) {
      out.push({ kind: "patient", id: c._id.toHexString(), name: c.name, why: why.join(", ") });
    }
  }
  return out;
}
