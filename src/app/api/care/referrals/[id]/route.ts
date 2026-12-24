import { mustDecideInInbox } from "@/server/admin-flow";
import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { mustCan, mustCanAny } from "@/server/permissions";
import { handle, parseId, readJson } from "@/server/http";
import { referralAction, referralActionSchema, referralDetail } from "@/server/referrals";

/** What stays on the website referral's own page once the inbox holds it. */
const NOT_DECISIONS = ["document-review", "start-service", "welcome"];

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => {
      const admin = await requireUser("admin");
      mustCanAny(admin, ["referrals.process", "referrals.triage"]);
      return { referral: await referralDetail(parseId((await params).id), admin) };
    }),
  );
}

export async function POST(request: Request, { params }: Params) {
  return handle(async () => {
    const admin = await requireUser("admin");
    const action = await readJson(request, referralActionSchema);
    // The triage decision checks its own permission; every other step is intake work.
    if (action.type !== "triage") mustCan(admin, "referrals.process");
    const id = parseId((await params).id);
    if (!NOT_DECISIONS.includes(action.type)) await mustDecideInInbox(id.toHexString());
    return referralAction(admin, id, action);
  });
}
