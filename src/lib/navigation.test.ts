import { describe, expect, it } from "vitest";
import { alertsFor, hubs, isActive, subLinkOf, subLinks } from "./navigation";

const lit = (path: string, hrefs: string[]) => hrefs.filter((h) => isActive(path, h));
const live = ["/care", "/care/therapists", "/profile"];

describe("sidebar highlighting", () => {
  it("lights exactly one entry on onboarding pages", () => {
    expect(lit("/care", live)).toEqual(["/care"]);
    expect(lit("/care/new", live)).toEqual(["/care"]);
    expect(lit("/care/abc123", live)).toEqual(["/care"]);
  });

  it("lights only Therapists on therapist pages", () => {
    expect(lit("/care/therapists", live)).toEqual(["/care/therapists"]);
    expect(lit("/care/therapists/abc123", live)).toEqual(["/care/therapists"]);
  });

  it("lights one admin entry for every page of its section", () => {
    const menu = ["/care", "/care/operations", "/care/reports", "/care/users", "/care/intake"];
    expect(lit("/care/patient-requests", menu)).toEqual(["/care/operations"]);
    expect(lit("/care/coordination/abc", menu)).toEqual(["/care/operations"]);
    expect(lit("/care/daily-audit/areas", menu)).toEqual(["/care/reports"]);
    expect(lit("/care/referrals/messages", menu)).toEqual(["/care/users"]);
    expect(lit("/care/intake", menu)).toEqual(["/care/intake"]);
  });

  it("counts what is waiting behind every tab of a section", () => {
    const alerts = { "/care/hr": 2, "/care/therapists": 1, "/messages": 4 };
    expect(alertsFor(alerts, "/care/therapists")).toBe(3);
    expect(alertsFor(alerts, "/messages")).toBe(4);
  });

  it("keeps single-record entries lit across their section", () => {
    expect(isActive("/sessions/oliver-grant/prepared", "/sessions/oliver-grant")).toBe(true);
    expect(isActive("/patients/emily-carter", "/patients")).toBe(true);
  });
});

describe("links under Reports", () => {
  const links = subLinks("/care/reports");

  it("gives each data report its own link and puts the rest behind one", () => {
    expect(links.map((l) => l.label)).toEqual([
      "Overview",
      "Appointment types",
      "Therapy services",
      "Patients",
      "Therapists",
      "Visits",
      "System stats",
      "Compare dates",
      "Checks and templates",
    ]);
    expect(links.flatMap((l) => l.tabs)).toHaveLength(hubs["/care/reports"]?.length ?? 0);
  });

  it("lights the link a page belongs to", () => {
    const at = (path: string) => subLinkOf(path, links)?.label;
    expect(at("/care/reports")).toBe("Overview");
    expect(at("/care/reports/system/visits")).toBe("Visits");
    expect(at("/care/reports/sample")).toBe("Checks and templates");
    expect(at("/care/daily-audit/history")).toBe("Checks and templates");
    expect(at("/care/patients")).toBeUndefined();
  });

  it("leaves the other sections as tabs", () => {
    expect(subLinks("/care/users")).toEqual([]);
    expect(subLinks(null)).toEqual([]);
  });
});
