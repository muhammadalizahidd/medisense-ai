import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { clientDetail } from "@/server/care-admin";
import { handle, parseId } from "@/server/http";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => {
      await requireUser("admin");
      return { client: await clientDetail(parseId((await params).id)) };
    }),
  );
}
