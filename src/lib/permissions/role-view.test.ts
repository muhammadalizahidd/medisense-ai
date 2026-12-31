import { describe, expect, it } from "vitest";
import {
  permissionGroups,
  permissionIds,
  permissions,
  reportDetailId,
  reportDomains,
  reportReadId,
} from "./catalogue";
import {
  changeSummary,
  groupPermissions,
  areaWords,
  levelOf,
  reportExtras,
  reportMatrix,
  sameSet,
  setMany,
  toggled,
} from "./role-view";

const held = (...ids: string[]) => new Set(ids);

describe("groupPermissions", () => {
  it("returns every group in catalogue order when nothing is filtered", () => {
    const groups = groupPermissions(held());
    expect(groups.map((g) => g.group)).toEqual([...permissionGroups]);
    expect(groups.reduce((n, g) => n + g.items.length, 0)).toBe(permissionIds.length);
  });

  it("counts what the role allows against the whole group", () => {
    const groups = groupPermissions(held("referrals.triage", "referrals.process"));
    const referrals = groups.find((g) => g.group === "Referrals and intake")!;
    expect(referrals.allowed).toBe(2);
    expect(referrals.total).toBe(3);
  });

  it("filters by the words in a label or description, ignoring case", () => {
    const groups = groupPermissions(held(), "  TRIAGE ");
    expect(groups.flatMap((g) => g.items.map((p) => p.id))).toEqual(["referrals.triage"]);
  });

  it("keeps whole-group counts while filtering", () => {
    const groups = groupPermissions(held("referrals.triage"), "triage");
    expect(groups[0]).toMatchObject({ allowed: 1, total: 3 });
    expect(groups[0]!.items).toHaveLength(1);
  });

  it("shows only allowed or only not allowed permissions", () => {
    const set = held("finance.work");
    const allowed = groupPermissions(set, "", "allowed").flatMap((g) => g.items.map((p) => p.id));
    expect(allowed).toEqual(["finance.work"]);
    const rest = groupPermissions(set, "", "not-allowed").flatMap((g) => g.items.map((p) => p.id));
    expect(rest).toHaveLength(permissionIds.length - 1);
    expect(rest).not.toContain("finance.work");
  });

  it("drops groups that end up empty, and returns nothing when nothing matches", () => {
    const groups = groupPermissions(held(), "refund");
    expect(groups.every((g) => g.items.length > 0)).toBe(true);
    expect(groupPermissions(held(), "zzzz-nothing")).toEqual([]);
  });
});

describe("changeSummary", () => {
  it("lists what was added and removed, in catalogue order", () => {
    const { added, removed } = changeSummary(
      ["finance.work", "referrals.process"],
      held("finance.work", "funding.edit", "schedule.manage"),
    );
    expect(added.map((p) => p.id)).toEqual(["schedule.manage", "funding.edit"]);
    expect(removed.map((p) => p.id)).toEqual(["referrals.process"]);
  });

  it("reports no change for an identical draft", () => {
    const { added, removed } = changeSummary(["finance.work"], held("finance.work"));
    expect(added.length + removed.length).toBe(0);
    expect(sameSet(held("finance.work"), ["finance.work"])).toBe(true);
    expect(sameSet(held("finance.work"), ["finance.work", "funding.edit"])).toBe(false);
  });
});

describe("levelOf", () => {
  it("says none, some or full", () => {
    expect(levelOf(new Set(), ["a", "b"])).toBe("none");
    expect(levelOf(new Set(["a", "z"]), ["a", "b"])).toBe("some");
    expect(levelOf(new Set(["a", "b"]), ["a", "b"])).toBe("full");
  });

  it("has plain words for every area", () => {
    for (const g of permissionGroups) expect(areaWords[g].about).toBeTruthy();
  });
});

describe("reportMatrix", () => {
  it("has a row for every domain and the permissions that belong to none", () => {
    const { rows, extras } = reportMatrix(held());
    expect(rows.map((r) => r.domain)).toEqual([...reportDomains]);
    expect(rows[0]).toEqual({
      domain: "Referrals",
      readId: reportReadId("Referrals"),
      detailId: reportDetailId("Referrals"),
    });
    expect(extras.map((p) => p.id)).toEqual(reportExtras.map((p) => p.id));
    expect(extras).toHaveLength(5);
  });

  it("accounts for every permission in the Reports group, so a new domain cannot be missed", () => {
    const { rows, extras } = reportMatrix(held());
    const shown = [...rows.flatMap((r) => [r.readId, r.detailId]), ...extras.map((p) => p.id)];
    const group = permissions.filter((p) => p.group === "Reports").map((p) => p.id);
    expect([...shown].sort()).toEqual([...group].sort());
  });

  it("filters rows by domain name and by the allowed switch", () => {
    expect(reportMatrix(held(), "audit").rows.map((r) => r.domain)).toEqual(["Audit"]);
    const set = held(reportReadId("Finance"));
    expect(reportMatrix(set, "", "allowed").rows.map((r) => r.domain)).toEqual(["Finance"]);
    expect(reportMatrix(set, "", "not-allowed").rows).toHaveLength(reportDomains.length);
    const both = held(reportReadId("Finance"), reportDetailId("Finance"));
    expect(reportMatrix(both, "", "not-allowed").rows.map((r) => r.domain)).not.toContain(
      "Finance",
    );
  });
});

describe("switching permissions", () => {
  it("toggles a permission on and off", () => {
    const on = toggled(held(), "finance.work");
    expect(on.has("finance.work")).toBe(true);
    expect(toggled(on, "finance.work").has("finance.work")).toBe(false);
  });

  it("does not change the set it was given", () => {
    const original = held("finance.work");
    toggled(original, "finance.work");
    setMany(original, ["funding.edit"], true);
    expect([...original]).toEqual(["finance.work"]);
  });

  it("allowing detail also allows read, and removing read also removes detail", () => {
    const detail = toggled(held(), reportDetailId("Audit"));
    expect(detail.has(reportReadId("Audit"))).toBe(true);
    const noRead = toggled(detail, reportReadId("Audit"));
    expect(noRead.has(reportDetailId("Audit"))).toBe(false);
    expect(noRead.has(reportReadId("Audit"))).toBe(false);
  });

  it("removing detail alone keeps read", () => {
    const both = held(reportReadId("Audit"), reportDetailId("Audit"));
    const next = toggled(both, reportDetailId("Audit"));
    expect(next.has(reportReadId("Audit"))).toBe(true);
    expect(next.has(reportDetailId("Audit"))).toBe(false);
  });

  it("allows or clears a whole set, keeping the read-and-detail rule", () => {
    const all = setMany(held(), [reportDetailId("Staff"), "finance.work"], true);
    expect([...all].sort()).toEqual(
      ["finance.work", reportDetailId("Staff"), reportReadId("Staff")].sort(),
    );
    const cleared = setMany(all, [reportReadId("Staff")], false);
    expect(cleared.has(reportDetailId("Staff"))).toBe(false);
    expect(cleared.has("finance.work")).toBe(true);
  });
});
