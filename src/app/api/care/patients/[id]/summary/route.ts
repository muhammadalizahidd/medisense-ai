import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { assertMyPatient } from "@/server/care-therapist";
import { handle, parseId } from "@/server/http";
import { participantProfile } from "@/server/participants";
import type { PatientSummaryDto } from "@/lib/live/patient-summary";

/** Contacts, consents and profile completeness for a patient the therapist treats. Read only. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async (): Promise<{ summary: PatientSummaryDto }> => {
      const user = await requireUser("therapist");
      const id = parseId((await params).id);
      await assertMyPatient(user, id);
      const p = await participantProfile(id);
      return {
        summary: {
          completeness: p.completeness,
          contacts: p.contacts
            .filter((c) => c.state !== "Revoked")
            .map((c) => ({
              id: c.id,
              name: c.name,
              role: c.role,
              responsibilities: c.responsibilities,
              state: c.state,
            })),
          consents: p.consents.map((c) => ({ key: c.key, label: c.label, state: c.state })),
        },
      };
    }),
  );
}
