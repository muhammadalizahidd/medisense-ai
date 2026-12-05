import { describe, expect, it } from "vitest";
import {
  applyRule,
  mergeRules,
  unitLabel,
  type RuleTemplate,
  type StoredRule,
} from "./audit-rules";

const tpl: RuleTemplate = {
  id: "unsigned-notes",
  unit: "hours",
  limit: 48,
  min: 4,
  max: 336,
  limitLabel: "Flag after",
  name: () => "Notes not signed",
  hint: (n) => `Not signed after ${n} hours.`,
  title: (n) => `Notes not signed within ${n} hours`,
  standard: (n) => `Sign within ${n} hours.`,
  what: "Unsigned notes",
};

const stored = (over: Partial<StoredRule>): StoredRule => ({
  _id: "unsigned-notes",
  template: "unsigned-notes",
  name: null,
  hint: null,
  enabled: true,
  limit: 48,
  severity: null,
  owner: null,
  policyId: null,
  builtIn: true,
  deleted: false,
  fromAi: false,
  version: 1,
  createdBy: "Neil Hensley",
  createdAt: new Date("2026-12-01T00:00:00Z"),
  updatedBy: "Neil Hensley",
  updatedAt: new Date("2026-12-01T00:00:00Z"),
  ...over,
});

describe("audit rules", () => {
  it("uses the template's defaults when nothing is stored", () => {
    const [r] = mergeRules([tpl], []);
    expect(r).toMatchObject({ id: "unsigned-notes", limit: 48, enabled: true, edited: false });
    expect(r?.hint).toBe("Not signed after 48 hours.");
  });

  it("applies a stored edit and writes the wording from the new number", () => {
    const [r] = mergeRules([tpl], [stored({ limit: 24, severity: "high" })]);
    expect(r).toMatchObject({ limit: 24, severity: "high", edited: true });
    expect(r?.title).toBe("Notes not signed within 24 hours");
  });

  it("keeps a stored number inside the template's range", () => {
    const [r] = mergeRules([tpl], [stored({ limit: 1 })]);
    expect(r?.limit).toBe(4);
  });

  it("lists added rules after the built-in ones, oldest first", () => {
    const rules = mergeRules(
      [tpl],
      [
        stored({ _id: "custom-b", builtIn: false, limit: 72, createdAt: new Date("2026-12-03") }),
        stored({ _id: "custom-a", builtIn: false, limit: 24, createdAt: new Date("2026-12-02") }),
      ],
    );
    expect(rules.map((r) => r.id)).toEqual(["unsigned-notes", "custom-a", "custom-b"]);
    expect(rules[1]?.builtIn).toBe(false);
  });

  it("reports findings under the rule's id with its fixed priority and owner", () => {
    const out = applyRule({ id: "custom-a", severity: "high", owner: "Clinical lead" }, [
      { key: "unsigned-notes:abc", severity: "medium" as const, owner: "Sarah Thompson" },
    ]);
    expect(out[0]).toMatchObject({
      key: "custom-a:abc",
      check: "custom-a",
      severity: "high",
      owner: "Clinical lead",
    });
  });

  it("leaves priority and owner to the record when the rule doesn't fix them", () => {
    const out = applyRule({ id: "unsigned-notes", severity: null, owner: null }, [
      { key: "unsigned-notes:abc", severity: "medium" as const, owner: "Sarah Thompson" },
    ]);
    expect(out[0]).toMatchObject({
      key: "unsigned-notes:abc",
      severity: "medium",
      owner: "Sarah Thompson",
    });
  });

  it("labels numbers with their unit", () => {
    expect(unitLabel("hours", 1)).toBe("1 hour");
    expect(unitLabel("days", 14)).toBe("14 days");
    expect(unitLabel("score", 80)).toBe("score 80");
  });
});
