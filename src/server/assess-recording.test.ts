import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UserDoc } from "./models";

/*
 * The recording's server rules, with the database replaced by small stand-ins: the consent gate on
 * starting, who may add audio, and that sending the same part twice stores it once.
 */

const id = new ObjectId();
let edit = true;
let ext: Record<string, unknown>;
const seen = new Set<string>();
const extUpdates: unknown[] = [];

vi.mock("server-only", () => ({}));
vi.mock("./db", () => ({
  collections: async () => ({
    db: {
      collection: () => ({
        createIndex: async () => undefined,
        updateOne: async (filter: { _id: string }) => {
          const fresh = !seen.has(filter._id);
          seen.add(filter._id);
          return { upsertedCount: fresh ? 1 : 0 };
        },
      }),
    },
  }),
}));
vi.mock("./live", () => ({ audit: async () => undefined }));
vi.mock("./permissions", () => ({ can: () => false }));
vi.mock("./assess", () => ({
  load: async () => ({ a: { _id: id, clientId: new ObjectId() } }),
  viewOf: () => ({ view: "clinical", edit }),
  extFor: async () => ext,
  exts: async () => ({
    updateOne: async (...args: unknown[]) => {
      extUpdates.push(args);
    },
  }),
  recordedSeconds: () => 0,
}));

const { putChunk, recordingControl } = await import("./assess-recording");
const user = { name: "Test Therapist", role: "therapist" } as unknown as UserDoc;
const audio = Buffer.from([1, 2, 3, 4]);

beforeEach(() => {
  edit = true;
  seen.clear();
  extUpdates.length = 0;
  ext = {
    ref: "ASM-00001",
    startedAt: new Date(),
    recordingConsent: "Obtained",
    consentLog: {},
    recording: null,
  };
});

describe("starting a recording", () => {
  it("is refused without the patient's yes", async () => {
    ext.recordingConsent = "Declined";
    await expect(recordingControl(user, id, "start")).rejects.toThrow(/not been agreed/);
    expect(extUpdates).toHaveLength(0);
  });

  it("is refused before the assessment has started", async () => {
    ext.startedAt = null;
    await expect(recordingControl(user, id, "start")).rejects.toThrow(/Start the assessment/);
  });

  it("is refused for anyone but the assessing therapist", async () => {
    edit = false;
    await expect(recordingControl(user, id, "start")).rejects.toThrow(/assessing therapist/);
  });

  it("is refused on a telehealth visit, where the room already records", async () => {
    ext.mode = "Telehealth";
    await expect(recordingControl(user, id, "start")).rejects.toThrow(/room records it/);
    expect(extUpdates).toHaveLength(0);
  });

  it("starts when consent is obtained", async () => {
    await expect(recordingControl(user, id, "start")).resolves.toMatchObject({
      status: "recording",
    });
    expect(extUpdates).toHaveLength(1);
  });
});

describe("audio parts", () => {
  beforeEach(() => {
    ext.recording = { status: "recording", deleted: null };
  });

  it("stores a part once, however many times it is sent", async () => {
    await expect(putChunk(user, id, 0, audio, "audio/webm")).resolves.toMatchObject({
      stored: true,
    });
    await expect(putChunk(user, id, 0, audio, "audio/webm")).resolves.toMatchObject({
      stored: false,
    });
    // Only the first send moved the counters.
    expect(extUpdates).toHaveLength(1);
  });

  it("refuses audio when nothing is being recorded", async () => {
    ext.recording = null;
    await expect(putChunk(user, id, 0, audio, "audio/webm")).rejects.toThrow(/no recording/);
  });

  it("refuses non-audio, empty and oversized parts", async () => {
    await expect(putChunk(user, id, 0, audio, "text/plain")).rejects.toThrow(/audio/);
    await expect(putChunk(user, id, 0, Buffer.alloc(0), "audio/webm")).rejects.toThrow(/empty/);
    await expect(putChunk(user, id, 0, Buffer.alloc(1_000_001), "audio/webm")).rejects.toThrow(
      /too large/,
    );
  });

  it("refuses audio from anyone but the assessing therapist", async () => {
    edit = false;
    await expect(putChunk(user, id, 1, audio, "audio/webm")).rejects.toThrow(/assessing therapist/);
  });
});
