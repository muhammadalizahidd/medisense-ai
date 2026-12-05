import { z } from "zod";
import { currentUser } from "@/server/auth";
import { askTools, callAskTool, toolVersion } from "@/server/ask/tools";
import type { UserDoc } from "@/server/models";

/**
 * Ask Medisense tools over the Model Context Protocol (JSON-RPC 2.0 on HTTP POST). The caller is
 * the signed-in session: identity, role and patient access are never taken from the request.
 * Results are the common tool envelope, as JSON text and as structured content.
 */

const PROTOCOL = "2025-06-18";

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: unknown };

const reply = (id: Rpc["id"], result: unknown) =>
  Response.json(
    { jsonrpc: "2.0", id: id ?? null, result },
    { headers: { "Cache-Control": "no-store" } },
  );
const fail = (id: Rpc["id"], code: number, message: string, status = 200) =>
  Response.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, { status });

async function signedIn(): Promise<UserDoc | null> {
  try {
    return await currentUser();
  } catch {
    return null;
  }
}

export async function GET() {
  // No server-initiated stream: every answer comes back on the POST.
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export async function POST(request: Request) {
  let msg: Rpc;
  try {
    msg = (await request.json()) as Rpc;
  } catch {
    return fail(null, -32700, "Parse error", 400);
  }
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string")
    return fail(msg?.id, -32600, "Invalid request", 400);

  // Notifications get no body.
  if (msg.id === undefined) return new Response(null, { status: 202 });

  if (msg.method === "initialize")
    return reply(msg.id, {
      protocolVersion: PROTOCOL,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "medisense-ask", title: "Ask Medisense", version: toolVersion },
      instructions:
        "Tools run as the signed-in Medisense user. Tools that change records only prepare a proposal; confirm_action carries it out after the person agrees.",
    });
  if (msg.method === "ping") return reply(msg.id, {});

  const user = await signedIn();
  if (!user) return fail(msg.id, -32001, "Sign in to Medisense first.", 401);

  if (msg.method === "tools/list")
    return reply(msg.id, {
      tools: askTools.map((t) => ({
        name: t.name,
        title: t.title,
        description: t.description,
        inputSchema: z.toJSONSchema(t.input, { io: "input", unrepresentable: "any" }),
        annotations: {
          readOnlyHint: t.readOnly,
          destructiveHint: false,
          idempotentHint: t.readOnly,
        },
      })),
    });

  if (msg.method === "tools/call") {
    const p = (msg.params ?? {}) as { name?: unknown; arguments?: unknown };
    if (typeof p.name !== "string") return fail(msg.id, -32602, "Tool name missing");
    const result = await callAskTool(user, p.name, p.arguments ?? {}, "mcp");
    return reply(msg.id, {
      content: [{ type: "text", text: JSON.stringify(result) }],
      structuredContent: result,
      isError:
        result.status === "invalid" ||
        result.status === "forbidden" ||
        result.status === "unavailable",
    });
  }

  return fail(msg.id, -32601, `Method not found: ${msg.method}`);
}
