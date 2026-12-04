import "server-only";
import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { TOOL_VERSION, type ToolResult, type ToolStatus } from "@/lib/ask/contracts";
import { collections } from "../db";
import { UserFacingError } from "../http";
import type { UserDoc } from "../models";

/**
 * Every Ask Medisense tool call runs through here: one trace per call with the tool, outcome,
 * access decision, elapsed time and a trace ID (spec §2 failure handling, §8 oversight). Filters
 * are kept as words; patient names and free text are never written to the trace.
 */

export type TraceDoc = {
  _id: ObjectId;
  traceId: string;
  tool: string;
  version: string;
  route: string;
  userId: ObjectId | null;
  role: string;
  outcome: ToolStatus;
  access: "allowed" | "denied";
  elapsedMs: number;
  filters: string[];
  message: string;
  at: Date;
};

async function traces() {
  const { db } = await collections();
  return db.collection<TraceDoc>("assistantTraces");
}

export const newTraceId = () => randomUUID().slice(0, 13);

/** Calls a tool, maps failures to the right status (never a silent zero), and records the trace. */
export async function runTraced<T>(
  user: UserDoc | null,
  tool: string,
  route: string,
  fn: (traceId: string) => Promise<Omit<ToolResult<T>, "tool" | "version" | "correlationId">>,
): Promise<ToolResult<T>> {
  const traceId = newTraceId();
  const started = Date.now();
  let result: ToolResult<T>;
  try {
    const r = await fn(traceId);
    result = { ...r, tool, version: TOOL_VERSION, correlationId: traceId };
  } catch (e) {
    const forbidden = e instanceof UserFacingError && /access|allowed|permission/i.test(e.message);
    const invalid = e instanceof UserFacingError && !forbidden;
    result = {
      status: forbidden ? "forbidden" : invalid ? "invalid" : "unavailable",
      tool,
      version: TOOL_VERSION,
      correlationId: traceId,
      filters: [],
      sources: [],
      freshness: new Date().toISOString(),
      message:
        e instanceof UserFacingError
          ? e.message
          : "The service didn't answer, so nothing was counted. Try again with the same request.",
      data: null,
    };
  }
  try {
    await (
      await traces()
    ).insertOne({
      _id: new ObjectId(),
      traceId,
      tool,
      version: TOOL_VERSION,
      route,
      userId: user?._id ?? null,
      role: user
        ? `${user.role}${user.staffRoles?.length ? `: ${user.staffRoles.join(", ")}` : ""}`
        : "signed out",
      outcome: result.status,
      access: result.status === "forbidden" ? "denied" : "allowed",
      elapsedMs: Date.now() - started,
      filters: result.filters.slice(0, 12),
      message: result.message.slice(0, 200),
      at: new Date(),
    });
  } catch {
    // A trace that can't be written never fails the answer.
  }
  return result;
}

export type TraceRowDto = {
  traceId: string;
  tool: string;
  route: string;
  role: string;
  outcome: ToolStatus;
  access: string;
  elapsedMs: number;
  filters: string[];
  message: string;
  at: string;
};

/** The latest traces for AI oversight, with a count per outcome. */
export async function recentTraces(limit = 100) {
  const col = await traces();
  const rows = await col.find({}).sort({ at: -1 }).limit(limit).toArray();
  return rows.map((t): TraceRowDto => ({
    traceId: t.traceId,
    tool: t.tool,
    route: t.route,
    role: t.role,
    outcome: t.outcome,
    access: t.access,
    elapsedMs: t.elapsedMs,
    filters: t.filters,
    message: t.message,
    at: t.at.toISOString(),
  }));
}

export const freshNow = () => new Date().toISOString();
export { randomUUID };
