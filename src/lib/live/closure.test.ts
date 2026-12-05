import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { closureRules, closureSchema, visitBookingOf } from "./intake";
import { sessionActionSchema } from "./sessions";

describe("closureRules", () => {
  it("needs nothing more when no follow-up is planned", () => {
    expect(closureRules({ choice: "none", dueDate: "", nextFocus: "" })).toEqual([]);
  });

  it("asks open next actions for a due date", () => {
    expect(closureRules({ choice: "book-follow-up", dueDate: "", nextFocus: "" })).toEqual([
      { path: ["dueDate"], message: "Choose when it's due" },
    ]);
  });

  it("asks a fuller assessment for its reason", () => {
    const issues = closureRules({
      choice: "assessment-needed",
      dueDate: "2026-12-12",
      nextFocus: " ",
    });
    expect(issues.map((i) => i.path[0])).toEqual(["nextFocus"]);
  });

  it("is enforced by the schema", () => {
    const bad = closureSchema.safeParse({
      serviceDelivered: "therapy",
      choice: "start-plan",
      nextFocus: "",
    });
    expect(bad.success).toBe(false);
    const ok = closureSchema.safeParse({
      serviceDelivered: "therapy",
      choice: "continue-plan",
      nextFocus: "",
    });
    expect(ok.success).toBe(true);
  });
});

describe("visitBookingOf", () => {
  const referral = {
    _id: new ObjectId(),
    reference: "MSR-TEST-0001",
    status: "Under Admin Review",
  };

  it("shows what reception recorded and what intake is still finishing", () => {
    const b = visitBookingOf(
      { reason: "Falls at home", visitPurpose: "first-visit", setting: "home" },
      {
        intake: {
          sections: {
            funding: { state: "pending" },
            address: { state: "complete" },
          },
        },
      } as Parameters<typeof visitBookingOf>[1],
      referral,
    );
    expect(b.reason).toBe("Falls at home");
    expect(b.visitPurpose).toBe("first-visit");
    expect(b.setting).toBe("home");
    expect(b.intakePending).toHaveLength(1);
    expect(b.referral).toMatchObject({ reference: "MSR-TEST-0001", ready: false });
  });

  it("marks an accepted referral ready and copes with no patient record", () => {
    const b = visitBookingOf({}, null, { ...referral, status: "Accepted" });
    expect(b.referral?.ready).toBe(true);
    expect(b.intakePending).toEqual([]);
    expect(b.reason).toBeNull();
  });
});

describe("visitBookingOf: what the clinician needs before the visit", () => {
  it("marks a visit held for referral review", () => {
    expect(visitBookingOf({ status: "tentative" }, null, null).held).toBe(true);
    expect(visitBookingOf({ status: "booked" }, null, null).held).toBe(false);
  });

  it("reads consent to care and communication needs from the record", () => {
    const b = visitBookingOf(
      {},
      {
        consents: [
          { key: "general-care", state: "Not asked" },
          { key: "privacy-notice", state: "Given" },
        ],
        profile: {
          language: "Arabic",
          interpreter: true,
          accessibility: ["Wheelchair access"],
          accessibilityNotes: "",
        },
      },
      null,
    );
    expect(b.consent).toBe("to-confirm");
    expect(b.needs).toEqual(["Interpreter: Arabic", "Wheelchair access"]);
  });

  it("leaves consent untracked on older records", () => {
    expect(visitBookingOf({}, { consents: [] }, null).consent).toBeNull();
  });

  it("shows a follow-up the next action recorded on the visit that asked for it", () => {
    const b = visitBookingOf({ visitPurpose: "follow-up" }, null, null, {
      ref: "APT-1000001",
      closure: { choice: "book-follow-up", nextFocus: "Practise shower transfers" },
    });
    expect(b.previous).toEqual({
      ref: "APT-1000001",
      choice: "Book follow-up",
      nextFocus: "Practise shower transfers",
    });
  });
});

describe("assessment choice at the visit", () => {
  it("accepts the four choices and nothing else", () => {
    for (const choice of ["brief", "prior", "formal", "only"]) {
      expect(sessionActionSchema.safeParse({ type: "assessment-choice", choice }).success).toBe(
        true,
      );
    }
    expect(
      sessionActionSchema.safeParse({ type: "assessment-choice", choice: "screening" }).success,
    ).toBe(false);
  });
});
