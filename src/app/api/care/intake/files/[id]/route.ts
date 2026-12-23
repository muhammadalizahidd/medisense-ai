import { referralFile } from "@/server/admin-flow";
import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";

/** An attachment from a referral email. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  let file: Awaited<ReturnType<typeof referralFile>> | undefined;
  const failed = await handle(async () => {
    file = await referralFile(await requireUser("admin"), (await params).id);
    return null;
  });
  if (!file) return failed;
  return new Response(new Uint8Array(file.data.buffer), {
    headers: {
      "content-type": file.mime,
      "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
