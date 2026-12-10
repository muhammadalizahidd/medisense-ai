import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

const found = vi.hoisted(() => ({ email: null as string | null }));
const notified = vi.hoisted(() => [] as { to: string[]; title: string }[]);
const perms = vi.hoisted(() => ({}) as Record<string, ObjectId[]>);

vi.mock("./db", () => ({
  collections: async () => ({
    users: {
      findOne: async (q: { email: string }) =>
        q.email === found.email ? { _id: new ObjectId() } : null,
    },
  }),
}));
vi.mock("./live", () => ({
  adminIds: async () => [],
  audit: async () => undefined,
  publish: async () => undefined,
  notify: async (ids: ObjectId[], note: { title: string }) => {
    notified.push({ to: ids.map((i) => i.toHexString()), title: note.title });
  },
}));
vi.mock("./permissions", () => ({
  staffWithPermission: async (p: string) => perms[p] ?? [],
}));

import { accountEmailFor, newPatientNotices, placeholderEmail, tellNewPatient } from "./intake";

const id = () => new ObjectId();

describe("the patient's app account email", () => {
  beforeEach(() => {
    found.email = null;
  });

  it("uses the real email, lower-cased", async () => {
    expect(await accountEmailFor("  Sam@Example.Test ", id())).toBe("sam@example.test");
  });

  it("refuses an email another account already uses", async () => {
    found.email = "sam@example.test";
    await expect(accountEmailFor("Sam@example.test", id())).rejects.toThrow(
      /already uses this email/,
    );
  });

  it("gives the phone-booking shortcut a placeholder that can't receive mail", async () => {
    const clientId = id();
    const email = await accountEmailFor("", clientId);
    expect(email).toBe(placeholderEmail(clientId));
    expect(email.endsWith("@intake.medisense.invalid")).toBe(true);
  });
});

describe("telling the team about a new patient", () => {
  const actor = id();
  const reception = id();
  const lead = id();

  beforeEach(() => {
    notified.length = 0;
    perms["schedule.manage"] = [actor, reception, lead];
    perms["referrals.process"] = [lead];
    perms["referrals.triage"] = [lead];
  });

  it("names no clinical detail in either notice", () => {
    const n = newPatientNotices({
      name: "Sam Example",
      mrn: "MSR-1",
      clientId: "abc",
      needsReview: true,
    });
    for (const note of [n.team, n.review!]) {
      expect(note.title + note.body).not.toMatch(/diagnos|risk of|behaviour/i);
      expect(note.href).toMatch(/^\/care\/abc(\?intake=review)?$/);
    }
    expect(
      newPatientNotices({ name: "A", mrn: "M", clientId: "c", needsReview: false }).review,
    ).toBeNull();
  });

  it("tells reception but not the person who added them", async () => {
    await tellNewPatient(
      { _id: actor },
      { name: "Sam Example", mrn: "MSR-1", clientId: id(), risk: false },
    );
    expect(notified).toHaveLength(1);
    expect(notified[0]?.to.sort()).toEqual([reception.toHexString(), lead.toHexString()].sort());
  });

  it("tells Clinical Leads a review is needed, instead of the general notice", async () => {
    await tellNewPatient(
      { _id: actor },
      { name: "Sam Example", mrn: "MSR-1", clientId: id(), risk: true },
    );
    const review = notified.find((n) => n.title.startsWith("Clinical review needed"));
    const general = notified.find((n) => n.title.startsWith("New patient"));
    expect(review?.to).toEqual([lead.toHexString()]);
    expect(general?.to).toEqual([reception.toHexString()]);
  });
});
