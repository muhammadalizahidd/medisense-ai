import { describe, expect, it } from "vitest";
import { addPatientSchema, defaultIntakeSettings, intakeRules } from "@/lib/live/intake";
import { quickBookInput } from "./quick-book";

const KEY = "6f1c2a8e-4b7d-4c1a-9e2f-3a5b7c9d1e2f";
const t = { discipline: "Occupational Therapy" as const, sessionMinutes: 60 };
const quick = {
  name: "Sam Example",
  phone: "0400 000 000",
  therapistId: "6b13434c1ac07e1a890437e9",
  start: "2026-12-08T00:30:00.000Z",
  telehealth: true,
  note: "",
};

describe("quickBookInput: the quick path uses the full booking rules", () => {
  it("books someone new with every section off, left pending for intake", () => {
    const i = addPatientSchema.parse(quickBookInput(quick, t, null, KEY));
    expect(i.mode).toBe("new");
    expect(i.core).toMatchObject({
      firstName: "Sam",
      lastName: "Example",
      setting: "telehealth",
      visitPurpose: "first-visit",
      minutes: 60,
      dobSkipReason: "Booked by phone",
    });
    expect(i.sections).toEqual({});
    const out = intakeRules({ ...i, emailOptional: true }, defaultIntakeSettings, "2026-12-05");
    expect(out.blockers).toEqual([]);
    expect(out.pending).toContain("dateOfBirth");
  });

  it("keeps a one-word name bookable, with the family name to confirm", () => {
    const i = quickBookInput({ ...quick, name: "Cher" }, t, null, KEY);
    expect(i.core.lastName).toBe("(to confirm)");
  });

  it("an in-person visit is a home visit, so the address rule still applies", () => {
    const i = addPatientSchema.parse(quickBookInput({ ...quick, telehealth: false }, t, null, KEY));
    const out = intakeRules({ ...i, emailOptional: true }, defaultIntakeSettings, "2026-12-05");
    expect(out.blockers.map((b) => b.path.join("."))).toContain("sections.address");
  });

  it("books an existing patient from their own record", () => {
    const i = quickBookInput(
      { ...quick, clientId: "6b13434c1ac07e1a890437ea", name: "", phone: "" },
      t,
      { name: "Ruth Example", phone: "0400 222 333", email: "", dateOfBirth: "1951-03-04" },
      KEY,
    );
    expect(i).toMatchObject({ mode: "existing", clientId: "6b13434c1ac07e1a890437ea" });
    expect(i.core).toMatchObject({
      firstName: "Ruth",
      dateOfBirth: "1951-03-04",
      dobSkipReason: "",
      phone: "0400 222 333",
      visitPurpose: "follow-up",
    });
    expect(addPatientSchema.safeParse(i).success).toBe(true);
  });
});
