import { createTaskSchema } from "@/lib/live/coord";
import { programOf } from "@/lib/live/program";
import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { createTask, taskList } from "@/server/coord";
import { ensureCoordSeed } from "@/server/coord-seed";
import { collections } from "@/server/db";
import { ensureFollowUpSeed } from "@/server/follow-ups-seed";
import { handle, readJson } from "@/server/http";

/** Module 17: tasks, the care team and the choices for a new task. */
export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => {
      const user = await requireUser("admin", "therapist");
      await ensureCoordSeed();
      await ensureFollowUpSeed();
      const db = await collections();
      const clients = await db.clients
        .find(
          user.role === "therapist"
            ? { "needs.therapistId": user.therapistId ?? null }
            : { "needs.therapistId": { $ne: null } },
          { projection: { name: 1, needs: 1, funding: 1, dateOfBirth: 1, consents: 1 } },
        )
        .limit(120)
        .toArray();
      const staff = await db.users
        .find(
          { role: { $in: ["therapist", "admin"] }, active: { $ne: false } },
          { projection: { name: 1, role: 1, staffRoles: 1, therapistId: 1 } },
        )
        .toArray();
      const ids = clients.map((c) => c._id);
      const [visits, plans] = await Promise.all([
        db.appointments
          .find(
            {
              clientId: { $in: ids },
              start: { $gte: new Date(Date.now() - 30 * 86_400_000) },
              status: { $ne: "cancelled" },
            },
            { projection: { clientId: 1, start: 1 } },
          )
          .sort({ start: 1 })
          .limit(2000)
          .toArray(),
        db.plans
          .find({ clientId: { $in: ids } }, { projection: { clientId: 1, goals: 1 } })
          .toArray(),
      ]);
      const day = (d: Date) =>
        d.toLocaleDateString("en-AU", {
          timeZone: "Australia/Brisbane",
          weekday: "short",
          day: "numeric",
          month: "short",
        });
      return {
        ...(await taskList(user)),
        options: {
          participants: clients.map((c) => {
            const own = visits.filter((v) => v.clientId?.equals(c._id));
            const next = own.find((v) => v.start.getTime() > Date.now());
            const consent = c.consents?.find(
              (x) => (x.key === "photos" || x.key === "share-coordinator") && x.state === "Given",
            );
            const links = [
              ...(next ? [`Next visit · ${day(next.start)}`] : []),
              ...own
                .filter((v) => v.start.getTime() <= Date.now())
                .slice(-2)
                .map((v) => `Visit · ${day(v.start)}`),
              ...plans
                .filter((p) => p.clientId.equals(c._id))
                .flatMap((p) => p.goals.slice(0, 3))
                .map((g) => `Goal · ${g.description.slice(0, 60)}`),
            ];
            return {
              clientId: c._id.toHexString(),
              name: c.name,
              program: programOf(c.funding, c.dateOfBirth),
              needs: c.needs
                .filter((n) => n.therapistId)
                // The therapist's own course of care first: new tasks are filed under it.
                .sort(
                  (a, b) =>
                    Number(Boolean(user.therapistId && b.therapistId?.equals(user.therapistId))) -
                    Number(Boolean(user.therapistId && a.therapistId?.equals(user.therapistId))),
                )
                .map((n) => ({ id: n.id, discipline: n.discipline })),
              team: staff
                .filter((s) =>
                  c.needs.some((n) => s.therapistId && n.therapistId?.equals(s.therapistId)),
                )
                .map((s) => s._id.toHexString()),
              nextVisit: next?.start.toISOString() ?? null,
              links: [...new Set(links)],
              consent: consent
                ? `Given · ${consent.respondent || consent.recordedBy}${consent.at ? ` · ${day(consent.at)}` : ""}`
                : null,
            };
          }),
          staff: staff.map((s) => ({
            id: s._id.toHexString(),
            name: s.name,
            role: s.role === "therapist" ? "Clinician" : (s.staffRoles ?? []).join(", ") || "Admin",
          })),
        },
      };
    }),
  );
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin", "therapist");
    return createTask(user, await readJson(request, createTaskSchema));
  });
}
