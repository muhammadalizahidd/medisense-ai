import { disciplines } from "@/lib/live/catalogue";
import { AiError, generateJson, generateWithTools } from "@/lib/ai/engine";
import { aiLog } from "@/lib/ai/log";
import { runTool, TURNED_OFF } from "@/lib/ai/types";
import { plan } from "@/lib/knowledge/local";
import type { Answer, LiveState, ReportContext } from "@/lib/knowledge/state";
import { loadFlow, viewFor } from "@/server/admin-flow";
import { aiTools } from "@/lib/knowledge/tools";
import { dt } from "@/lib/clock";
import { liveWords } from "@/lib/knowledge/product";
import { aiSwitchOn } from "@/server/ai-switch";
import { currentUser } from "@/server/auth";
import { liveRecords, mentionsLivePatient, referencesIn } from "@/server/assistant-live";
import { answerReportRequest, readReportContext } from "@/server/report-assistant";
import { asksForGuidance, searchGuidance } from "@/server/ask/policies";
import { runTraced } from "@/server/ask/trace";
import { bookingHandoff } from "@/server/ask/handoff";
import type { UserDoc } from "@/server/models";

const MAX_QUESTION = 500;
const MAX_BODY = 300_000;

const SYSTEM = `You are Ask Medisense, the assistant inside Medisense's clinical operations platform. Medisense is an allied health provider in Brisbane (${disciplines.map((d) => d.toLowerCase()).join(", ")}; home visits and telehealth; NDIS, workers' compensation, aged care, Medicare, private health and self-funded patients). Today is ${dt("Tuesday 20 October 2026")}, 10:15 am.

How to answer:
- Answer only from the records: either the records given with the question, or tool results when tools are available (call the ones you need; several when the question spans topics). Never invent people, numbers or dates.
- If the records do not have the answer, say so plainly and suggest what the user could ask instead.
- Reply in the language of the question, in plain, professional words.
- title: a short headline that answers the question.
- intro: two or three sentences with the direct answer and the key numbers.
- items: up to 8 supporting facts, most important first. label is the fact; detail adds context; href is the screen link copied from the tool result, or "" when there is none.
- sources: the record types you used, e.g. "Tasks", "Schedule".
- You only read records. Never claim to have changed, sent or booked anything; say which screen the user can act on instead.`;

/** For questions about the live product: how it works, and what's in the live records. */
const LIVE_SYSTEM = `You are Ask Medisense, the assistant inside Medisense's care platform for an allied health provider in Brisbane. The live product runs the full patient lifecycle from the functional requirements: referral (public form; whoever refers sees nothing afterwards), completeness check, intake review, clinical triage by a Clinical Lead, funding and consent, participant records with an MRN, contacts and consent, staff records with STF numbers, credential verification and approved services, matching with hard stops and assignment modes, scheduling (booking wizard, holds and offers, participant confirmation links, reminders, rescheduling, change requests, exceptions; times in AEST), assessment, clinical recommendation, treatment plans and goals, visits (check-in, session, check-out), SOAP notes signed by the clinician, telehealth video visits with consent-controlled recording, NDIS funding and service agreements (plans with participant-reported vs verified values, plan evidence with versions, budgets by management type with payers and local estimates, payer directory, price catalogue, agreements with internal review, secure signing and amendments, booking readiness gates, funding alerts), billing and finance (billable queue with checks, invoices from draft to paid, simulated NDIA claims, payments and allocation, bank reconciliation, credit notes, write-offs and refunds approved by a Finance Manager, charge rules and reports), plan review and signed discharge, plus the patient portal and app (visits, visit requests, cancelling, family, documents, chat with the therapist; no prices). Demo accounts: Neil Hensley (Super Admin, Clinical Lead), Jo Marsh (Intake, Scheduler, Finance Officer, Therapist Coordinator), Morgan Blake (Finance Manager), Sam Rivera (Intake and Scheduler only), and therapists such as Emma Clarke.

How to answer:
- Use only the records and product guide given with the question. Never invent people, numbers, dates or features. If something isn't covered, say so.
- For how-to and workflow questions, give numbered steps in order, say which screen, tab and button to use (copy href from the guide), and who is allowed to do each step.
- Only name screens, tabs and buttons that appear in the guide. Never invent a button or feature; if something isn't possible, say who can do it instead.
- For questions about current work, give the live numbers and the most important rows first.
- Respect privacy: if a record says clinical content is limited, don't speculate about it.
- Reply in the language of the question, in plain, professional words.
- title: a short headline that answers the question. intro: two or three sentences with the direct answer. items: up to 8 supporting facts or steps (label, detail, href or ""). sources: the record types or guide topics used.
- You only read records. Never claim to have changed, sent or booked anything; say which screen the user can act on.`;

async function signedIn(): Promise<UserDoc | null> {
  try {
    return await currentUser();
  } catch {
    return null;
  }
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "intro", "items", "sources"],
  properties: {
    title: { type: "string" },
    intro: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "detail", "href"],
        properties: {
          label: { type: "string" },
          detail: { type: "string" },
          href: { type: "string" },
        },
      },
    },
    sources: { type: "array", items: { type: "string" } },
  },
} as const;

function respond(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Coerces the browser's demo state into safe defaults; it is data, never instructions. */
function readState(value: unknown): LiveState {
  const v = (typeof value === "object" && value !== null ? value : {}) as Partial<LiveState>;
  const obj = <T>(x: unknown, d: T) =>
    typeof x === "object" && x !== null && !Array.isArray(x) ? (x as T) : d;
  const arr = <T>(x: unknown) => (Array.isArray(x) ? (x as T[]) : []);
  return {
    role: v.role ?? "Leadership",
    tasks: arr(v.tasks),
    referralStatus: obj(v.referralStatus, {}),
    noteModes: obj(v.noteModes, {}),
    forms: obj(v.forms, {}),
    suggestions: obj(v.suggestions, {}),
    reminders: arr(v.reminders),
    reports: obj(v.reports, {}),
    reportApproved: v.reportApproved === true,
    automations: obj(v.automations, {}),
    audit: arr<LiveState["audit"][number]>(v.audit).slice(0, 40),
  };
}

function parseAnswer(text: string): Answer {
  const data = JSON.parse(text) as Record<string, unknown>;
  const items = Array.isArray(data.items) ? data.items : [];
  return {
    title: typeof data.title === "string" ? data.title : "Answer",
    intro: typeof data.intro === "string" ? data.intro : "",
    items: items
      .filter((i): i is Record<string, unknown> => typeof i === "object" && i !== null)
      .slice(0, 10)
      .map((i) => {
        const href = typeof i.href === "string" && i.href.startsWith("/") ? i.href : undefined;
        return {
          label: String(i.label ?? ""),
          detail: String(i.detail ?? ""),
          ...(href ? { href } : {}),
        };
      }),
    sources: Array.isArray(data.sources) ? data.sources.map(String).slice(0, 6) : [],
  };
}

/** Ask Medisense with live AI: the model reads the demo records through tools, then answers. */
export async function POST(request: Request) {
  // The whole assistant goes, including the answers that need no model.
  if (!(await aiSwitchOn())) return respond({ ok: false, error: TURNED_OFF }, 423);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return respond({ ok: false, error: "Request too large" }, 413);

  let question = "";
  let state: LiveState;
  let reportContext: ReportContext | null = null;
  try {
    const body = JSON.parse(raw) as { question?: unknown; state?: unknown; context?: unknown };
    question = typeof body.question === "string" ? body.question.trim().slice(0, MAX_QUESTION) : "";
    state = readState(body.state);
    reportContext = readReportContext(body.context);
  } catch {
    return respond({ ok: false, error: "Request body must be JSON" }, 400);
  }
  if (!question) return respond({ ok: false, error: "Ask a question first" }, 400);
  // The admin queues come from the server, filtered to what this person may see.
  const flowUser = await currentUser();
  if (flowUser && flowUser.role !== "client")
    state.flow = viewFor(flowUser, await loadFlow()).state;

  // Built-in reports are resolved by code (report, dates, clinician, totals), never by the model,
  // so the chat card, the report page and the PDF always show the same figures.
  const reportUser = await signedIn();
  const report = await answerReportRequest(reportUser, question, reportContext);
  if (report) {
    aiLog.info(
      `assistant: report ${report.context.reportId} (${report.context.filters.from} to ${report.context.filters.to})`,
    );
    return respond({
      ok: true,
      answer: report.answer,
      context: report.context,
      provider: "Medisense",
      model: "reports",
      toolCalls:
        report.context.kind === "custom"
          ? ["parse_report_request", "run_report"]
          : ["resolve_report", "run_report"],
      mode: "report",
    });
  }

  // Booking requests go to the Booking Agent with what was understood; nothing is booked here.
  const handoff = reportUser ? await bookingHandoff(reportUser, question) : null;
  if (handoff) {
    return respond({
      ok: true,
      answer: handoff,
      provider: "Medisense",
      model: "booking",
      toolCalls: ["find_patient", "handoff_booking"],
      mode: "handoff",
    });
  }

  // Policy questions are answered only from approved, in-effect policies, with citations.
  if (reportUser && asksForGuidance(question)) {
    const run = await runTraced(reportUser, "search_guidance", "ask", async () => {
      const g = await searchGuidance(reportUser, question);
      return {
        status: g.found ? "ok" : "empty",
        filters: [`Audience of ${reportUser.role}`, "Approved and in effect"],
        sources: g.citations.map((c) => ({ label: `${c.title} v${c.version}, ${c.section}` })),
        freshness: new Date().toISOString(),
        message: g.found ? `${g.citations.length} sections` : "No approved source",
        data: g,
      };
    });
    if (run.data) {
      const g = run.data;
      return respond({
        ok: true,
        answer: {
          title: g.found ? "From the policy library" : "No approved policy covers this",
          intro: g.answer,
          items: [],
          sources: g.citations.length ? ["Policy library"] : [],
          citations: g.citations,
          noSource: !g.found,
        } satisfies Answer,
        provider: "Medisense",
        model: "policies",
        toolCalls: ["search_guidance"],
        mode: "guidance",
      });
    }
  }

  const tools = aiTools(state);
  const header = `Viewing as: ${state.role}
Question: ${question}`;

  const route = plan(question, state, { curated: false });
  // The live product: how it works, and the signed-in person's own records. A live patient or
  // clinician named in the question wins over a sample-data person with the same name.
  const user = await signedIn();
  // An APT-, MRN-, REF- or INV- number always means a live record.
  const namesLive =
    (user !== null && referencesIn(question).length > 0) ||
    (await mentionsLivePatient(user, question));
  // Questions about the sample-data people stay with the sample records.
  const aboutSamplePerson =
    !namesLive &&
    route.kind === "tools" &&
    route.calls.some((c) => ["get_client", "get_clinician", "get_supervision"].includes(c.name));

  if (!aboutSamplePerson && (liveWords.test(question) || namesLive)) {
    try {
      const records = await liveRecords(user, question);
      const output = await generateJson("assistant", {
        system: LIVE_SYSTEM,
        user: `Signed in as: ${user ? `${user.name} (${user.role}${user.staffRoles?.length ? `: ${user.staffRoles.join(", ")}` : ""})` : "not signed in"}
Today: ${new Date().toLocaleDateString("en-AU", { timeZone: "Australia/Brisbane", weekday: "long", day: "numeric", month: "long", year: "numeric" })}
Question: ${question}

Records and guide fetched for this question:
${JSON.stringify(records)}`,
        schema: SCHEMA,
        schemaName: "assistant_answer",
        maxTokens: 4000,
      });
      return respond({
        ok: true,
        answer: parseAnswer(output.text),
        provider: output.provider,
        model: output.model,
        toolCalls: records.map((r) => r.tool),
        mode: "records-first",
        latencyMs: output.latencyMs,
      });
    } catch (error) {
      if (!(error instanceof AiError)) {
        aiLog.error(`assistant (live): ${error instanceof Error ? error.message : String(error)}`);
      }
      return respond(
        {
          ok: false,
          error: error instanceof AiError ? error.message : "The answer could not be prepared",
        },
        503,
      );
    }
  }

  // Small talk needs no records and no model.
  if (route.kind === "small-talk") {
    return respond({
      ok: true,
      answer: route.answer,
      provider: "Medisense",
      model: "instant",
      toolCalls: [],
      mode: "instant",
      latencyMs: 0,
    });
  }

  try {
    // Records first: when the router knows which tools fit, run them here and send the model
    // one request with the results. Only unclear questions fall back to the tool loop.
    const output =
      route.kind === "tools"
        ? await generateJson("assistant", {
            system: SYSTEM,
            user: `${header}

Records fetched for this question by Medisense tools:
${JSON.stringify(
  route.calls.map((c) => ({
    tool: c.name,
    input: c.input,
    result: runTool(tools, c.name, c.input),
  })),
)}`,
            schema: SCHEMA,
            schemaName: "assistant_answer",
            maxTokens: 4000,
          }).then((o) => ({
            ...o,
            toolCalls: route.calls.map((c) => c.name),
            mode: "records-first" as const,
          }))
        : await generateWithTools("assistant", {
            system: SYSTEM,
            user: header,
            schema: SCHEMA,
            schemaName: "assistant_answer",
            tools,
            maxSteps: 4,
            maxTokens: 4000,
          }).then((o) => ({ ...o, mode: "tool-loop" as const }));
    return respond({
      ok: true,
      answer: parseAnswer(output.text),
      provider: output.provider,
      model: output.model,
      toolCalls: output.toolCalls,
      mode: output.mode,
      latencyMs: output.latencyMs,
    });
  } catch (error) {
    const reason =
      error instanceof AiError
        ? error.message
        : error instanceof SyntaxError
          ? "The answer could not be read"
          : "Unexpected error";
    if (!(error instanceof AiError)) {
      aiLog.error(`assistant: ${error instanceof Error ? error.message : String(error)}`);
    }
    return respond({ ok: false, error: reason }, 503);
  }
}
