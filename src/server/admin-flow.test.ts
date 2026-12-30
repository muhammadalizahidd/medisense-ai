import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FlowState } from "@/lib/admin-flow/types";
import type { UserDoc } from "./models";

/*
 * The workflow's saved record: filled once, carried from day to day, and never written over by
 * someone working from an older copy.
 */

type Doc = { _id: string; state: FlowState; rev: number };
const db = vi.hoisted(() => ({ doc: null as unknown, down: false }));

vi.mock("next/server", async (original) => ({
  ...(await original<object>()),
  after: () => {},
}));
vi.mock("./db", () => {
  const guard = () => {
    if (db.down) throw new Error("connection dropped");
  };
  const flow = {
    findOne: async () => {
      guard();
      return db.doc ? structuredClone(db.doc) : null;
    },
    updateOne: async (
      where: { rev?: number },
      change: { $set?: Partial<Doc>; $setOnInsert?: Partial<Doc> },
    ) => {
      guard();
      const doc = db.doc as Doc | null;
      if (change.$setOnInsert) {
        if (!doc) db.doc = structuredClone({ _id: "live", ...change.$setOnInsert });
        return { matchedCount: doc ? 1 : 0 };
      }
      if (!doc || doc.rev !== where.rev) return { matchedCount: 0 };
      db.doc = structuredClone({ ...doc, ...change.$set });
      return { matchedCount: 1 };
    },
  };
  return {
    DatabaseUnavailable: class extends Error {},
    collections: async () => {
      throw new Error("no website referrals here");
    },
    getDb: async () => ({ collection: () => flow }),
  };
});

import { actOnFlow, loadFlow, viewFor } from "./admin-flow";

const memory = globalThis as { __medisenseFlow?: FlowState };
const saved = () => db.doc as Doc;
const sarah = { name: "Sarah Thompson", role: "therapist" } as UserDoc;
const draft = (fromD: number) => ({
  type: "leave.create",
  leaveType: "Annual leave",
  fromD,
  toD: fromD,
  part: "all",
  draft: true,
  note: "mine",
});
const at = (iso: string) =>
  vi.useFakeTimers({ now: new Date(`${iso}T10:00:00+10:00`), toFake: ["Date"] });

beforeEach(() => {
  vi.stubEnv("CONNECTION_STRING", "mongodb://test");
  // These checks work on the starting records.
  vi.stubEnv("SAMPLE_DATA", "on");
  db.doc = null;
  db.down = false;
  memory.__medisenseFlow = undefined;
  at("2026-12-22");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("the saved workflow", () => {
  it("is still there after a restart and on the next day", async () => {
    await actOnFlow(sarah, draft(70));
    memory.__medisenseFlow = undefined;
    at("2026-12-23");
    const state = await loadFlow();
    expect(state.seededFor).toBe("2026-12-23");
    expect(state.leave.find((l) => l.note === "mine")?.fromD).toBe(69);
    expect(saved().state.seededFor).toBe("2026-12-23");
  });

  it("keeps both changes when another server saved first", async () => {
    await loadFlow();
    const other = memory.__medisenseFlow;
    await actOnFlow(sarah, draft(70));
    memory.__medisenseFlow = other;
    await actOnFlow(sarah, draft(71));
    expect(saved().state.leave.filter((l) => l.note === "mine")).toHaveLength(2);
  });

  it("says so, and never shows or saves starting data, when the database can't be reached", async () => {
    await actOnFlow(sarah, draft(70));
    const rev = saved().rev;
    memory.__medisenseFlow = undefined;
    db.down = true;
    await expect(loadFlow()).rejects.toThrow("connection dropped");
    await expect(actOnFlow(sarah, draft(71))).rejects.toThrow();
    db.down = false;
    expect(saved().rev).toBe(rev);
  });
});

describe("what a portal account sees", () => {
  const clientId = new ObjectId();
  const account = (name: string, more: Partial<UserDoc> = {}) =>
    ({ name, role: "client", clientId, ...more }) as UserDoc;
  const seen = (user: UserDoc, state: FlowState) => viewFor(user, state).state;

  it("is nobody's record when its own isn't in the workflow, even with the same name", async () => {
    const state = structuredClone(await loadFlow());
    for (const p of state.patients) p.liveClientId = undefined;
    for (const user of [account("New Person"), account("Harper Nguyen")]) {
      const view = seen(user, state);
      expect(view.patients).toEqual([]);
      expect(view.visits).toEqual([]);
      expect(view.changes).toEqual([]);
      expect(view.notices).toEqual([]);
      expect(view.appRequests).toEqual([]);
      expect(view.therapists).toEqual([]);
    }
    await expect(
      actOnFlow(account("New Person", { clientId: new ObjectId() }), {
        type: "app.create",
        patientId: "harper-nguyen",
      }),
    ).rejects.toThrow(/No patient is linked/);
  });

  it("is its own patient, found by record id", async () => {
    const state = structuredClone(await loadFlow());
    const harper = state.patients.find((p) => p.id === "harper-nguyen");
    if (harper) harper.liveClientId = clientId.toHexString();
    const view = seen(account("Any Name"), state);
    expect(view.patients.map((p) => p.id)).toEqual(["harper-nguyen"]);
    expect(view.visits.length).toBeGreaterThan(0);
    expect(view.visits.every((v) => v.patientId === "harper-nguyen")).toBe(true);
    // A linked patient whose appointments aren't shared.
    const limited = account("Any Name", {
      homeClientId: new ObjectId(),
      accessScope: ["Documents"],
    });
    expect(seen(limited, state).visits).toEqual([]);
  });
});
