import { describe, expect, it } from "vitest";
import { applyAction, type FlowAction } from "./actions";
import { answersFrom, readByRules, tidyAnswers } from "./email-reading";
import { compareRows, matchesFor } from "./referral-duplicates";
import { blankAnswers, missingFrom, type Answers } from "./referral-fields";
import { DEFAULT_MESSAGES, healthWordIn, MESSAGE_KEYS, templateProblem } from "./referrer-messages";
import { seedFlow } from "./seed";
import type { FlowState } from "./types";

const JO = { name: "Jo Bennett", role: "admin" as const };
const from = { name: "Priya Nair", email: "priya@example.test" };
const body = `Hello,

Please see below a referral for OT.

Name: Zelda Quist
Date of birth: 14/03/2019
Address: 12 Fern Street, Chermside QLD 4032
Mother: Ana Quist 0412 555 010
NDIS number: 430 111 222

Kind regards,
Priya Nair
Support Coordinator
0400 555 020`;
const src = { email: body, letters: [] };
const full: Answers = {
  ...blankAnswers(),
  first: "Zelda",
  last: "Quist",
  dob: "14/03/2019",
  street: "12 Fern Street",
  suburb: "Chermside",
  postcode: "4032",
  contactName: "Ana Quist",
  contactPhone: "0412 555 010",
  contactEmail: "ana@example.test",
  program: "Early Childhood",
  fundingRef: "430111222",
  services: "OT",
  referrerName: "Priya Nair",
  referrerEmail: "priya@example.test",
};
const run = (s: FlowState, a: FlowAction) => applyAction(s, a, JO);
const arrive = (s: FlowState, id = "EM-1", subject = "New referral") =>
  run(s, {
    type: "email.add",
    id,
    from,
    subject,
    body,
    via: "Email",
    files: [{ id: "f1", name: "letter.pdf", size: "20 KB", mime: "application/pdf" }],
    fields: readByRules(src, from, subject),
  });
const newest = (s: FlowState) => {
  const r = s.referrals[0];
  if (!r) throw new Error("no referral");
  return r;
};
const phone = (s: FlowState, answers: Answers, more = {}) =>
  run(s, { type: "referral.phone", answers, consent: true, notes: "", seconds: 200, ...more });

describe("reading an email", () => {
  it("finds the details and where each came from", () => {
    const f = readByRules(src, from, "New referral");
    const a = answersFrom(f);
    expect(a).toMatchObject({
      first: "Zelda",
      last: "Quist",
      dob: "14/03/2019",
      suburb: "Chermside",
      postcode: "4032",
      services: "OT",
      referrerName: "Priya Nair",
    });
    expect(f.referrerName?.source).toBe("signature");
    expect(f.dob?.source).toBe("email");
  });

  it("never trusts an AI answer whose words aren't in the email", () => {
    const f = tidyAnswers(
      [{ key: "medicare", value: "2950 12345 1", quote: "Medicare 2950 12345 1", sure: true }],
      src,
    );
    expect(f.medicare?.sure ?? false).toBe(false);
  });
});

describe("an email becomes a referral only when a person saves it", () => {
  it("goes to Needs review with nothing missing, keeping its attachment", () => {
    const s = seedFlow();
    const before = s.referrals.length;
    arrive(s);
    expect(s.referrals).toHaveLength(before);
    expect(missingFrom(full, "Email")).toEqual([]);
    run(s, { type: "email.save", id: "EM-1", answers: full, ask: false });
    const r = newest(s);
    expect(r.stage).toBe("needs-review");
    expect(r.documents.map((d) => d.name)).toContain("letter.pdf");
    expect(s.sentMessages?.[0]).toMatchObject({ key: "received", referralId: r.id });
    expect(() => run(s, { type: "email.save", id: "EM-1", answers: full, ask: false })).toThrow();
  });

  it("won't go to review with a gap, but can ask the referrer", () => {
    const s = seedFlow();
    arrive(s);
    const gap = { ...full, dob: "" };
    expect(() => run(s, { type: "email.save", id: "EM-1", answers: gap, ask: false })).toThrow(
      /Date of birth/,
    );
    run(s, {
      type: "email.save",
      id: "EM-1",
      answers: gap,
      ask: true,
      reply: "Please send it. {Reference}",
    });
    const r = newest(s);
    expect(r.stage).toBe("needs-info");
    const asked = s.sentMessages?.find((m) => m.key === "info");
    expect(asked?.email.body).toBe(`Please send it. ${r.id}`);
    // The reply joins the referral instead of starting another.
    arrive(s, "EM-2", `Re: ${r.id}`);
    expect(r.stage).toBe("needs-review");
    expect(s.intakeEmails?.find((e) => e.id === "EM-2")?.status).toBe("saved");
  });

  it("can be put aside and brought back", () => {
    const s = seedFlow();
    arrive(s);
    run(s, { type: "email.notReferral", id: "EM-1" });
    expect(s.intakeEmails?.[0]?.status).toBe("not-referral");
    run(s, { type: "email.restore", id: "EM-1" });
    expect(s.intakeEmails?.[0]?.status).toBe("waiting");
  });
});

describe("a phone call", () => {
  it("needs the patient's agreement and lands by what is missing", () => {
    const s = seedFlow();
    expect(() => phone(s, full, { consent: false })).toThrow(/agrees/);
    phone(s, full);
    expect(newest(s).stage).toBe("needs-review");
    phone(s, { ...full, first: "Omar", last: "Vance", contactPhone: "0412 555 099", program: "" });
    expect(newest(s).stage).toBe("needs-info");
  });
});

describe("duplicates", () => {
  const two = () => {
    const s = seedFlow();
    phone(s, { ...full, medicare: "" });
    const first = newest(s);
    phone(s, { ...full, services: "Speech", suburb: "Aspley", medicare: "2950123451" });
    return { s, first, second: newest(s) };
  };

  it("flags the second referral and compares it row by row", () => {
    const { s, first, second } = two();
    expect(second.pills[0]?.label).toBe("Possible duplicate");
    const m = matchesFor(s, second)[0];
    if (!m) throw new Error("no match");
    expect(m).toMatchObject({ kind: "referral", id: first.id, strong: true });
    const result = Object.fromEntries(compareRows(second, m).map((r) => [r.key, r.result]));
    expect(result).toMatchObject({
      name: "Same",
      medicare: "Fills a gap",
      services: "Adds a service",
      address: "Different",
    });
  });

  it("joins them, filling gaps and taking only the changes chosen", () => {
    const { s, first, second } = two();
    run(s, { type: "referral.merge", id: second.id, target: `referral:${first.id}`, take: [] });
    expect(s.referrals.some((r) => r.id === second.id)).toBe(false);
    expect(first.services.map((x) => x.discipline)).toEqual(["OT", "Speech"]);
    expect(first.suburb).toBe("Chermside");
    expect(first.medicare).toBe("2950123451");
    expect(first.pills.some((p) => p.label === "Possible duplicate")).toBe(false);
    expect(s.merged?.[0]?.copy.id).toBe(second.id);
  });

  it("remembers not the same person, and asks why when kept separate", () => {
    const { s, first, second } = two();
    const target = `referral:${first.id}`;
    expect(() =>
      run(s, { type: "referral.separate", id: second.id, target, reason: "" }),
    ).toThrow();
    run(s, { type: "referral.notSame", id: second.id, target });
    expect(matchesFor(s, second)).toEqual([]);
    expect(matchesFor(s, first).some((m) => m.id === second.id)).toBe(false);
  });

  it("treats a shared family mobile as a weak match", () => {
    const s = seedFlow();
    phone(s, full);
    phone(s, { ...full, first: "Hugo", dob: "02/02/2016" });
    const m = matchesFor(s, newest(s));
    expect(m.length).toBeGreaterThan(0);
    expect(m.every((x) => !x.strong)).toBe(true);
  });
});

describe("a safety note", () => {
  it("waits for the clinical lead, and only they can record the check", () => {
    const s = seedFlow();
    phone(s, { ...full, safety: "Dog in the yard" });
    const r = newest(s);
    expect(r.risk).toBe("Dog in the yard");
    const check = { type: "referral.clinicalCheck", id: r.id, note: "Dog kept inside" };
    expect(() => run(s, check)).toThrow(/clinical lead/);
    applyAction(s, check, { ...JO, name: "Neil Hensley", canTriage: true });
    expect(r.clinicalCheck?.by).toBe("Neil Hensley");
  });

  it("can't be accepted, or offered, until a reported risk is checked", () => {
    const s = seedFlow();
    phone(s, { ...full, safety: "Dog in the yard" });
    const r = newest(s);
    const decide = (decision: string) => ({
      type: "referral.decide",
      id: r.id,
      decisions: r.services.map((x) => ({
        discipline: x.discipline,
        decision,
        reason: "Outside our area",
        reviewD: 7,
      })),
    });
    expect(() => run(s, decide("accept"))).toThrow(/clinical lead/);
    expect(() => run(s, decide("waitlist"))).toThrow(/clinical lead/);
    expect(() =>
      run(s, { type: "referral.offer", id: r.id, therapistId: "emma-clarke", times: [] }),
    ).toThrow(/Accept this referral/);
    expect(r.patientId).toBeUndefined();
    applyAction(
      s,
      { type: "referral.clinicalCheck", id: r.id, note: "Dog kept inside" },
      { ...JO, name: "Neil Hensley", canTriage: true },
    );
    run(s, decide("accept"));
    expect(r.stage).toBe("ready");
  });
});

describe("messages", () => {
  it("keeps health details out of every text", () => {
    for (const k of MESSAGE_KEYS) {
      expect(healthWordIn(DEFAULT_MESSAGES[k].text)).toBeNull();
      expect(templateProblem(DEFAULT_MESSAGES[k])).toBeNull();
    }
    expect(templateProblem({ ...DEFAULT_MESSAGES.received, text: "Your speech therapy" })).toMatch(
      /health/,
    );
  });

  it("sends nothing when turned off", () => {
    const s = seedFlow();
    run(s, { type: "message.edit", key: "received", ...DEFAULT_MESSAGES.received, on: false });
    phone(s, full);
    expect(s.sentMessages ?? []).toEqual([]);
  });

  it("holds Not accepted until a person approves it", () => {
    const s = seedFlow();
    phone(s, full);
    run(s, { type: "referral.decline", id: newest(s).id, reason: "Outside our service area" });
    const m = s.sentMessages?.find((x) => x.key === "declined");
    expect(m?.state).toBe("to-check");
    run(s, { type: "message.approve", id: m?.id });
    expect(m?.state).toBe("going");
  });
});
