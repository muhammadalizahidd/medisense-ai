import { requireUser } from "@/server/auth";
import { collections } from "@/server/db";
import { notificationDto } from "@/server/dto";
import { handle } from "@/server/http";

/** A therapist's notice opens their own page for the item, and reads without task codes. */
const forTherapist = <T extends { title: string; href: string }>(n: T): T => ({
  ...n,
  title: n.title.replace(/ TASK-\d+/g, ""),
  href: n.href
    .replace(/^\/care\/coordination\//, "/therapist/coordination/")
    .replace(/^\/care\/operations\/tasks\/|^\/therapist\/tasks\//, "/therapist/coordination/")
    .replace(/^\/(mobile\/therapist|therapist\/?)$/, "/therapist/today")
    .replace(/^\/care\/([a-f0-9]{24})$/, "/therapist/patients/$1"),
});

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const { notifications } = await collections();
    const rows = await notifications
      .find({ userId: user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray();
    const list = rows.map(notificationDto);
    return { notifications: user.role === "therapist" ? list.map(forTherapist) : list };
  });
}

/** Marks everything read when the person opens the list. */
export async function POST() {
  return handle(async () => {
    const user = await requireUser();
    const { notifications } = await collections();
    await notifications.updateMany({ userId: user._id, read: false }, { $set: { read: true } });
    return { ok: true };
  });
}
