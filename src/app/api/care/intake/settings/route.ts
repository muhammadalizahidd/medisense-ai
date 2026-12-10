import { cached, cacheKey } from "@/server/cache";
import { intakeSettingsSchema } from "@/lib/live/intake";
import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { can, canAny, mustCan, mustCanAny } from "@/server/permissions";

const CLINICAL = ["referrals.process", "referrals.triage"] as const;
import { intakeSettingsWithMeta, setIntakeSettings } from "@/server/settings";

/** What a booking needs before it can be confirmed, and whether this person may change it. */
export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => {
      const admin = await requireUser("admin");
      mustCanAny(admin, ["referrals.process", "schedule.manage"]);
      return {
        ...(await intakeSettingsWithMeta()),
        canChange: can(admin, "referrals.triage"),
        canClinical: canAny(admin, CLINICAL),
      };
    }),
  );
}

/** The rules are a clinical policy, so the clinical lead sets them. */
export async function PUT(request: Request) {
  return handle(async () => {
    const admin = await requireUser("admin");
    mustCan(admin, "referrals.triage");
    const next = await readJson(request, intakeSettingsSchema);
    return {
      ...(await setIntakeSettings(admin, next)),
      canChange: true,
      canClinical: canAny(admin, CLINICAL),
    };
  });
}
