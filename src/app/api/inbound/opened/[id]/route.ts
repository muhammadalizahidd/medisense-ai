import { after } from "next/server";
import { emailOpened } from "@/server/admin-flow";

const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

/** The one-pixel picture in a referral email; loading it marks the email as opened. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  after(() => emailOpened(id));
  return new Response(PIXEL, {
    headers: { "content-type": "image/gif", "cache-control": "no-store" },
  });
}
