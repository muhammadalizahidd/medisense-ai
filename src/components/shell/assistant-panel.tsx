"use client";

import { VisitMixView } from "@/features/ask/visit-mix";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CalendarPlus,
  CalendarX2,
  History,
  MessageSquare,
  Search,
  Trash2,
  UserPlus,
  CheckCircle2,
  FileText,
  CornerDownLeft,
  Download,
  FileBarChart,
  Minimize2,
  Sigma,
  SquarePen,
  Lock,
  Maximize2,
  PlayCircle,
  Receipt,
  Route,
  ShieldCheck,
  Stethoscope,
  Video,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PenNib } from "@/components/ai/provenance";
import { Caption } from "@/components/ui/card";
import type { KeyStatus } from "@/lib/ai/engine";
import { BookingAgent } from "@/features/live/booking-agent";
import { BookForTabs, type BookFor } from "@/features/live/quick-book";
import { api, useSession } from "@/lib/live/client";
import { relativeTime } from "@/lib/live/time";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { AssistantChat, AssistantChatSummary } from "@/server/assistant-chats";
import { answerQuestion, roleQuestions } from "@/lib/assistant";
import { answerLocally, smallTalk } from "@/lib/knowledge/local";
import type { Answer, LiveState, ReportCard, ReportContext } from "@/lib/knowledge/state";
import { findTopics, liveWords } from "@/lib/knowledge/product";
import { fromTopic, matchWorkflow, workflowGuides } from "@/lib/knowledge/workflows";
import { useDemoStore } from "@/state/demo-store";

type Exchange = {
  id: number;
  question: string;
  answer: Answer | null;
  engine: string;
  toolCalls: string[];
  notice: string | null;
};

type LiveResponse =
  | {
      ok: true;
      answer: Answer;
      provider: string;
      model: string;
      toolCalls: string[];
      mode: "instant" | "records-first" | "tool-loop" | "report" | "guidance" | "handoff";
      context?: ReportContext;
    }
  | { ok: false; error: string };

type Resolved = Omit<Exchange, "id" | "question">;

const GUIDE = "Medisense guide";

const modeLabel = {
  instant: "no AI call",
  "records-first": "1 AI call",
  "tool-loop": "tool loop",
  report: "report service",
  guidance: "policy library",
  handoff: "booking handoff",
};

/** The last report shown in this tab: a follow-up ("only show Sarah") narrows it. */
let reportContext: ReportContext | null = null;

/** Answers for this tab, keyed by question and demo state: asking again costs no call. */
const answerCache = new Map<string, Resolved>();

function liveState(): LiveState {
  const s = useDemoStore.getState();
  return {
    role: s.role,
    tasks: s.tasks,
    referralStatus: s.referrals,
    noteModes: Object.fromEntries(Object.entries(s.caseNotes).map(([id, n]) => [id, n.mode])),
    forms: s.forms,
    suggestions: s.suggestions,
    reminders: s.reminders,
    reports: s.reports,
    reportApproved: s.report.approved,
    automations: s.automations,
    audit: s.audit.slice(0, 40),
  };
}

let statusRequest: Promise<KeyStatus | null> | null = null;

function aiStatus() {
  statusRequest ??= fetch("/api/ai/status")
    .then((res) => res.json() as Promise<KeyStatus>)
    .catch(() => null);
  return statusRequest;
}

/**
 * Cheapest path first: small talk and repeat questions answer instantly; everything else goes
 * to live AI (records fetched first, one call) or, without a working key, to the local tools.
 */
export async function resolveQuestion(question: string): Promise<Resolved> {
  // Standard workflows are fixed guides: they open instantly and are never labelled as AI.
  const guide = matchWorkflow(question);
  if (guide) return { answer: guide.answer, engine: GUIDE, toolCalls: [], notice: null };

  const state = liveState();
  const talk = smallTalk(question, state);
  if (talk) return { answer: talk, engine: "Instant · no AI call", toolCalls: [], notice: null };

  // Drafting an email keeps its prepared draft so the text box always appears.
  if (/\bemail\b|write to|message to/i.test(question)) {
    return {
      answer: answerQuestion(question, state),
      engine: "Prepared draft",
      toolCalls: [],
      notice: null,
    };
  }

  // Any demo action adds an audit entry, so the cache never serves a stale answer.
  const key = `${state.role}|${state.audit.length}|${JSON.stringify(reportContext)}|${question.trim().toLowerCase()}`;
  const cached = answerCache.get(key);
  if (cached) return { ...cached, engine: `${cached.engine} · cached` };

  const status = await aiStatus();
  let notice: string | null = null;
  if (status?.state === "valid") {
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, state, context: reportContext }),
      });
      const data = (await res.json()) as LiveResponse;
      if (data.ok) {
        if (data.context) reportContext = data.context;
        const resolved: Resolved = {
          answer: data.answer,
          engine: `Live AI · ${data.provider} · ${data.model} · ${modeLabel[data.mode]}`,
          toolCalls: data.toolCalls,
          notice: null,
        };
        answerCache.set(key, resolved);
        return resolved;
      }
      notice = `Live AI unavailable (${data.error}). Answered from records instead.`;
    } catch {
      notice = "Live AI unreachable. Answered from records instead.";
    }
  }

  // How-to questions about the live product fall back to the written product guide.
  const topic = liveWords.test(question) ? findTopics(question, 1)[0] : undefined;
  if (topic) {
    return { answer: fromTopic(topic), engine: GUIDE, toolCalls: [], notice };
  }

  const local = answerLocally(question, state);
  return {
    answer: local.answer,
    engine: status?.state === "valid" ? "Records" : "Records · no AI key",
    toolCalls: local.toolCalls.filter((t) => t !== "curated"),
    notice,
  };
}

const CHATS = "/api/assistant/chats";

const pending = (question: string): Exchange => ({
  id: Date.now() + Math.random(),
  question,
  answer: null,
  engine: "",
  toolCalls: [],
  notice: null,
});

/**
 * "Ask Medisense": answers any question about the demo records. With a provider key the model
 * reads the records through tools (like an MCP server); without one, the tools run locally.
 * It reads only; people act. Mounted fresh each time it opens.
 */
export function AssistantPanel({
  initialQuestion,
  onClose,
  variant = "drawer",
}: {
  initialQuestion: string;
  onClose: () => void;
  /** A drawer over any screen, or the whole assistant on its own page. */
  variant?: "drawer" | "page";
}) {
  const page = variant === "page";
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<"ask" | "agent">("ask");
  /** A booking request handed over from the Ask tab; a new one remounts the agent with it. */
  const [handoff, setHandoff] = useState<{ text: string; n: number } | null>(null);
  const [bookFor, setBookFor] = useState<BookFor>("existing");
  const { user: account } = useSession();
  const admin = account?.role === "admin";
  // A question typed in the top bar starts resolving as soon as the panel opens.
  const [initial] = useState(() => {
    const text = initialQuestion.trim();
    return text ? { exchange: pending(text), result: resolveQuestion(text) } : null;
  });
  const [history, setHistory] = useState<Exchange[]>(() => (initial ? [initial.exchange] : []));
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  // The newest exchange sits at the bottom, next to the box, as in chat apps.
  useEffect(() => {
    if (history.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [history]);
  const role = useDemoStore((s) => s.role);
  const questions = roleQuestions[role];
  const asked = new Set(history.map((h) => h.question));
  const next = questions.filter((q) => !asked.has(q)).slice(0, 3);
  const busy = history.some((h) => !h.answer);

  // Finished exchanges are saved for the signed-in person, so a chat can be reopened later.
  const signedIn = Boolean(account);
  const [chatId, setChatId] = useState<string | null>(null);
  const [chats, setChats] = useState<AssistantChatSummary[]>([]);
  const savedKey = useRef("");
  useEffect(() => {
    if (!page || !signedIn) return;
    api<{ chats: AssistantChatSummary[] }>(CHATS)
      .then((r) => setChats(r.chats))
      .catch(() => setChats([]));
  }, [page, signedIn]);
  useEffect(() => {
    if (!signedIn || busy) return;
    const done = history.filter((h) => h.answer);
    const key = done.map((h) => h.id).join(",");
    if (!done.length || key === savedKey.current) return;
    savedKey.current = key;
    api<AssistantChatSummary>(CHATS, {
      body: {
        action: "save",
        id: chatId,
        exchanges: done.map((h) => ({
          question: h.question,
          answer: h.answer,
          engine: h.engine,
          toolCalls: h.toolCalls,
          notice: h.notice,
        })),
      },
    })
      .then((saved) => {
        setChatId(saved.id);
        setChats((list) => [saved, ...list.filter((c) => c.id !== saved.id)]);
      })
      .catch(() => undefined);
  }, [history, busy, signedIn, chatId]);

  async function openChat(id: string) {
    if (busy) return;
    const chat = await api<AssistantChat>(`${CHATS}?id=${encodeURIComponent(id)}`).catch(
      () => null,
    );
    if (!chat) return;
    const restored = chat.exchanges.map((x, i) => ({ ...x, id: Date.now() + i }));
    savedKey.current = restored.map((h) => h.id).join(",");
    reportContext = null;
    setChatId(chat.id);
    setMode("ask");
    setHistory(restored);
  }

  async function removeChat(id: string) {
    await api(CHATS, { body: { action: "delete", id } }).catch(() => undefined);
    setChats((list) => list.filter((c) => c.id !== id));
    if (id === chatId) {
      setChatId(null);
      savedKey.current = "";
      setHistory([]);
    }
  }

  async function fill(exchange: Exchange) {
    const result = await resolveQuestion(exchange.question);
    setHistory((h) => h.map((x) => (x.id === exchange.id ? { ...x, ...result } : x)));
  }

  function ask(q: string) {
    const text = q.trim();
    if (!text || busy) return;
    const exchange = pending(text);
    setHistory((h) => [...h, exchange]);
    setQuestion("");
    void fill(exchange);
  }

  useEffect(() => {
    if (!initial) return;
    let active = true;
    void initial.result.then((result) => {
      if (active) {
        setHistory((h) => h.map((x) => (x.id === initial.exchange.id ? { ...x, ...result } : x)));
      }
    });
    return () => {
      active = false;
    };
  }, [initial]);

  useEffect(() => {
    inputRef.current?.focus();
    if (page) return undefined;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, page]);

  const [featured, ...popular] = questions;
  const modeTabs = (
    <div
      role="tablist"
      aria-label="Assistant mode"
      className="grid grid-cols-2 gap-1 rounded-card border border-border bg-sunken p-1"
    >
      {(
        [
          ["ask", "Ask questions"],
          ["agent", "Booking agent"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={mode === id}
          onClick={() => setMode(id)}
          className={`cursor-pointer rounded-control px-3 py-1.5 text-small font-semibold transition-colors duration-140 ${mode === id ? "bg-surface text-ink-900 ring-1 ring-border" : "text-ink-500 hover:text-ink-900"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <>
      {!page && (
        <button
          type="button"
          aria-label="Close assistant"
          tabIndex={-1}
          onClick={onClose}
          className="fixed inset-0 z-40 cursor-default bg-ink-900/24"
        />
      )}
      <aside
        role={page ? undefined : "dialog"}
        aria-modal={page ? undefined : true}
        aria-label="Ask Medisense AI"
        className={
          page
            ? "flex h-[calc(100dvh-var(--topbar-h)-4.75rem)] min-h-[600px] flex-col overflow-hidden rounded-card border border-border bg-page"
            : "fixed inset-y-0 right-0 z-41 flex w-180 max-w-full flex-col overflow-hidden rounded-l-sheet bg-page shadow-overlay"
        }
      >
        {page && (
          <PageBar
            tabs={modeTabs}
            canReset={history.length > 0 && mode === "ask"}
            onReset={() => {
              reportContext = null;
              savedKey.current = "";
              setChatId(null);
              setHistory([]);
            }}
          />
        )}
        <div
          className={page ? "grid min-h-0 flex-1 lg:grid-cols-[26rem_minmax(0,1fr)]" : "contents"}
        >
          {!page && (
            <header className="border-b border-border bg-surface px-6 pt-6 pb-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 flex-none items-center justify-center rounded-full border border-accent-fill/40 bg-accent-fill/10">
                    <PenNib className="size-4 text-accent-fill" />
                  </span>
                  <div>
                    <p className="label-caps text-accent-fill">Medisense intelligence</p>
                    <h2 className="mt-0.5 type-display text-h2 text-ink-900">Ask Medisense AI</h2>
                  </div>
                </div>
                {!page && (
                  <div className="flex items-center gap-2">
                    <Link
                      href="/assistant"
                      onClick={onClose}
                      title="Open the assistant on its own page"
                      className="group flex h-9 items-center gap-2 rounded-full border border-accent-fill/30 bg-accent-tint pr-3.5 pl-1.5 text-small font-semibold text-accent transition-colors duration-(--duration-fast) hover:border-accent-fill hover:bg-accent-fill hover:text-on-accent hover:no-underline active:scale-[0.98]"
                    >
                      <span className="flex size-6 items-center justify-center rounded-full bg-accent-fill text-on-accent transition-colors duration-(--duration-fast) group-hover:bg-on-accent group-hover:text-accent">
                        <Maximize2 className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
                      </span>
                      Full page
                    </Link>
                    <button
                      type="button"
                      aria-label="Close assistant"
                      title="Close"
                      onClick={onClose}
                      className="flex size-9 cursor-pointer items-center justify-center rounded-full border border-over/25 bg-over-bg text-over transition-colors duration-(--duration-fast) hover:border-over-dot hover:bg-over-dot hover:text-on-accent active:scale-[0.95]"
                    >
                      <X className="size-4.5" strokeWidth={2.4} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-4">{modeTabs}</div>
              <p className={`mt-3 text-small text-ink-500 ${mode === "agent" ? "hidden" : ""}`}>
                Your practice, in plain English. Ask about patients, the team, the schedule, reports
                or compliance.
              </p>
            </header>
          )}
          {page && mode === "agent" && (
            <BookingRail
              admin={admin}
              newPatient={admin && bookFor === "new"}
              onNewPatient={() => setBookFor("new")}
              onTry={(text) => {
                setBookFor("existing");
                setHandoff({ text, n: Date.now() });
              }}
              onAsk={(text) => {
                setMode("ask");
                ask(text);
              }}
            />
          )}
          {page && mode === "ask" && (
            <TryAsking
              disabled={busy}
              onAsk={ask}
              chats={chats}
              openId={chatId}
              onOpen={(id) => void openChat(id)}
              onDelete={(id) => void removeChat(id)}
              guides={workflowGuides.map((g) => ({ id: g.id, name: g.name, question: g.question }))}
            />
          )}
          <div className={page ? "flex min-h-0 flex-col" : "contents"}>
            {mode === "agent" && page && (
              <div className="flex min-h-0 flex-1 flex-col">
                {admin && (
                  <div className="px-8 pt-5">
                    <div className="mx-auto w-full max-w-6xl">
                      <BookForTabs value={bookFor} onChange={setBookFor} />
                    </div>
                  </div>
                )}
                {admin && bookFor === "new" ? (
                  <div className="min-h-0 flex-1 overflow-y-auto px-8 py-5">
                    <div className="mx-auto w-full max-w-6xl">
                      <AddInIntake />
                    </div>
                  </div>
                ) : (
                  <BookingAgent key={handoff?.n ?? 0} initialText={handoff?.text ?? ""} page />
                )}
              </div>
            )}
            {mode === "agent" && !page && (
              <div className="flex-1 overflow-y-auto px-6 py-5">
                {admin && (
                  <div className="mb-4">
                    <BookForTabs value={bookFor} onChange={setBookFor} />
                  </div>
                )}
                {admin && bookFor === "new" ? (
                  <AddInIntake />
                ) : (
                  <BookingAgent key={handoff?.n ?? 0} initialText={handoff?.text ?? ""} />
                )}
              </div>
            )}
            <div
              className={
                mode === "agent"
                  ? "hidden"
                  : `flex-1 overflow-y-auto py-5 ${page ? "px-8 [&>*]:mx-auto [&>*]:max-w-6xl" : "px-6"}`
              }
            >
              {history.length === 0 && page && (
                <PageWelcome name={account?.name ?? ""} onAsk={ask} />
              )}
              {history.length === 0 && !page && (
                <div>
                  {featured && (
                    <button
                      type="button"
                      onClick={() => ask(featured)}
                      className="group block w-full cursor-pointer rounded-card border border-accent-fill/50 bg-accent-tint px-4 py-3.5 text-left transition-colors hover:border-accent-fill"
                    >
                      <span className="label-caps text-accent">Start here</span>
                      <span className="mt-1 flex items-center justify-between gap-3 font-display text-section font-medium text-ink-900">
                        {featured}
                        <ArrowRight
                          className="size-4 flex-none text-accent transition-transform group-hover:translate-x-0.5"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="mt-0.5 block text-caption text-ink-700">
                        What Medisense does for your team, in one answer.
                      </span>
                    </button>
                  )}

                  <div className="mt-6 mb-2 label-caps">Workflow guides</div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {workflowGuides.map((g) => {
                      const Icon = {
                        patient: Route,
                        therapist: Stethoscope,
                        telehealth: Video,
                        billing: Receipt,
                        privacy: ShieldCheck,
                        try: PlayCircle,
                      }[g.id];
                      const name = g.name;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => ask(g.question)}
                          className={`group flex cursor-pointer flex-col items-start gap-2 rounded-card border border-border bg-surface px-4 py-3.5 text-left transition-colors hover:border-accent-fill ${g.id === "try" ? "sm:col-span-2" : ""}`}
                        >
                          <span className="flex size-8 items-center justify-center rounded-control bg-accent-tint text-accent">
                            <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
                          </span>
                          <span className="text-small font-semibold text-ink-900 group-hover:text-accent">
                            {name}
                          </span>
                          <span className="text-caption text-ink-500">{g.blurb}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-6 mb-2 label-caps">Most asked by {role.toLowerCase()}</div>
                  <ol className="overflow-hidden rounded-card border border-border bg-surface">
                    {popular.map((q, i) => (
                      <li key={q} className="border-t border-border first:border-t-0">
                        <button
                          type="button"
                          onClick={() => ask(q)}
                          className="group flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-canvas"
                        >
                          <span className="w-5 flex-none font-display text-small text-accent">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <span className="flex-1 text-small font-medium text-ink-900">{q}</span>
                          <ArrowRight
                            className="size-3.5 flex-none text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-3 text-caption text-ink-500">
                    Or ask in your own words. Every answer comes from your Medisense records and
                    takes you straight to where you can act.
                  </p>
                </div>
              )}

              {history.map(({ id, question: q, answer, engine, toolCalls, notice }, index) => (
                <section key={id} className="mb-7">
                  <div className="flex justify-end">
                    <p className="max-w-[85%] rounded-card rounded-br-control bg-accent-tint px-3.5 py-2 text-small text-ink-900">
                      {q}
                    </p>
                  </div>

                  <article className="mt-3 overflow-hidden rounded-card border border-l-2 border-border border-l-accent-fill bg-surface shadow-hairline">
                    <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
                      <span className="flex items-center gap-1.5 label-caps text-ink-700">
                        {engine === GUIDE ? (
                          <BookOpen
                            className="size-3.5 text-ink-700"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        ) : (
                          <PenNib className="size-3.5 text-ink-700" />
                        )}
                        {engine === GUIDE ? "Medisense guide" : "Medisense AI"}
                      </span>
                      {answer && (
                        <span
                          className="text-caption text-ink-500"
                          title={[engine, toolCalls.join(", "), notice].filter(Boolean).join(" · ")}
                        >
                          {engine === GUIDE ? "Standard workflow" : "From Medisense records"}
                        </span>
                      )}
                    </div>

                    {!answer ? (
                      <div
                        className="flex flex-col gap-2.5 px-4 py-4"
                        aria-label="Reading the records"
                      >
                        <span className="h-4 w-3/5 animate-pulse rounded-tag bg-sunken" />
                        <span className="h-3 w-full animate-pulse rounded-tag bg-sunken" />
                        <span className="h-3 w-4/5 animate-pulse rounded-tag bg-sunken" />
                        <span className="mt-1 text-caption text-ink-500">
                          Reading your records…
                        </span>
                      </div>
                    ) : (
                      <div className="px-4 pt-3.5 pb-3">
                        <h3 className="font-display text-section font-medium text-ink-900">
                          {answer.title}
                        </h3>
                        <p className="mt-1.5 text-small leading-relaxed text-ink-700">
                          {answer.intro}
                        </p>
                        {answer.report && <ReportResultCard card={answer.report} />}
                        {answer.citations && answer.citations.length > 0 && (
                          <Citations
                            list={answer.citations}
                            nearest={answer.noSource === true}
                            library={admin}
                          />
                        )}
                        {answer.handoff && (
                          <button
                            type="button"
                            onClick={() => {
                              setBookFor("existing");
                              setHandoff({ text: answer.handoff?.summary ?? q, n: Date.now() });
                              setMode("agent");
                            }}
                            className="mt-3 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-control bg-accent-fill px-3.5 text-small font-semibold text-on-accent hover:bg-accent-fill-hover"
                          >
                            <CalendarPlus className="size-4" aria-hidden="true" /> Continue in
                            Booking Agent
                          </button>
                        )}

                        {answer.items.length > 0 && (
                          <ol className="mt-3 flex flex-col gap-0.5">
                            {answer.items.map((item, i) => {
                              const marker = (
                                <span className="mt-0.5 flex size-5 flex-none items-center justify-center rounded-full bg-accent-tint text-label font-semibold text-accent">
                                  {i + 1}
                                </span>
                              );
                              return (
                                <li key={`${i}-${item.label}`}>
                                  {item.href ? (
                                    <Link
                                      href={item.href}
                                      onClick={onClose}
                                      className="group -mx-2 flex items-start gap-2.5 rounded-control px-2 py-2 transition-colors hover:bg-canvas hover:no-underline"
                                    >
                                      {marker}
                                      <span className="min-w-0 flex-1">
                                        <span className="block text-small font-semibold text-ink-900 group-hover:text-accent">
                                          {item.label}
                                        </span>
                                        {item.detail && <Caption>{item.detail}</Caption>}
                                      </span>
                                      <ArrowRight
                                        className="mt-1 size-3.5 flex-none text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                                        strokeWidth={1.5}
                                        aria-hidden="true"
                                      />
                                    </Link>
                                  ) : item.detail ? (
                                    <div className="-mx-2 flex items-start gap-2.5 px-2 py-2">
                                      {marker}
                                      <span className="min-w-0 flex-1">
                                        <span className="block text-small font-semibold text-ink-900">
                                          {item.label}
                                        </span>
                                        <Caption>{item.detail}</Caption>
                                      </span>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => ask(item.label)}
                                      className="group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-2.5 rounded-control px-2 py-2 text-left transition-colors hover:bg-canvas"
                                    >
                                      {marker}
                                      <span className="flex-1 text-small font-semibold text-ink-900 group-hover:text-accent">
                                        {item.label}
                                      </span>
                                      <ArrowRight
                                        className="size-3.5 flex-none text-ink-400 group-hover:text-accent"
                                        strokeWidth={1.5}
                                        aria-hidden="true"
                                      />
                                    </button>
                                  )}
                                </li>
                              );
                            })}
                          </ol>
                        )}

                        {answer.draft && (
                          <textarea
                            readOnly
                            rows={10}
                            value={answer.draft}
                            aria-label="Draft email"
                            className="mt-3 w-full resize-y rounded-control border border-border-strong bg-sunken px-3 py-2 text-small text-ink-900"
                          />
                        )}

                        <p className="mt-3 border-t border-border pt-2.5 text-caption text-ink-500">
                          {engine === GUIDE
                            ? "Standard Medisense workflow. Open a step to go to its screen."
                            : answer.report
                              ? "Figures counted from Medisense records, the same as the report page and PDF."
                              : "AI answer. Check before acting; a person makes every decision."}
                        </p>
                      </div>
                    )}
                  </article>

                  {index === history.length - 1 && answer && next.length > 0 && (
                    <div className="mt-4">
                      <div className="mb-2 label-caps">Ask next</div>
                      <div className="flex flex-wrap gap-1.5">
                        {next.map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => ask(n)}
                            disabled={busy}
                            className="cursor-pointer rounded-full border border-border bg-surface px-3 py-1.5 text-left text-caption font-semibold text-ink-700 transition-colors hover:border-accent-fill hover:bg-accent-tint hover:text-accent disabled:cursor-wait disabled:opacity-60"
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              ))}
              <div ref={endRef} aria-hidden="true" />
            </div>

            {mode !== "agent" && (
              <div className={`border-t border-border bg-page pt-3 pb-1 ${page ? "px-8" : "px-6"}`}>
                <div className={page ? "mx-auto w-full max-w-6xl pb-3" : ""}>
                  <form
                    className="flex items-center gap-1.5 rounded-card border border-border-strong bg-surface p-1.5 shadow-lift transition-colors focus-within:border-accent-fill"
                    onSubmit={(e) => {
                      e.preventDefault();
                      ask(question);
                    }}
                  >
                    <input
                      ref={inputRef}
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="e.g. Which NDIS patients have a plan review this month?"
                      aria-label="Question"
                      className="h-9 min-w-0 flex-1 bg-transparent px-2.5 text-small text-ink-900 outline-none placeholder:text-ink-500 focus-visible:shadow-none focus-visible:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!question.trim() || busy}
                      className="flex h-9 cursor-pointer items-center gap-1.5 rounded-control bg-accent-fill px-3.5 text-small font-semibold text-on-accent transition-colors hover:bg-accent-fill-hover disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Ask
                      <CornerDownLeft className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </form>
                  {page && (
                    <p className="mt-2 flex items-center justify-center gap-1.5 text-caption text-ink-500">
                      <Lock className="size-3.5 text-accent" strokeWidth={1.5} aria-hidden="true" />
                      Private to Medisense · read-only · every answer is logged
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        {!page && <PrivacyLine agent={mode === "agent"} />}
      </aside>
    </>
  );
}

/** The policy sections a guidance answer used, each with its document, version and section. */
function Citations({
  list,
  nearest,
  library,
}: {
  list: NonNullable<Answer["citations"]>;
  nearest: boolean;
  /** Office staff can open the library; others see the quoted section only. */
  library: boolean;
}) {
  return (
    <section className="mt-3 flex flex-col gap-2">
      <p className="label-caps text-ink-500">{nearest ? "Nearest sections" : "Sources"}</p>
      {list.map((c, i) => (
        <details
          key={`${c.versionId}-${c.section}`}
          className="group rounded-control border border-border bg-surface px-3 py-2"
        >
          <summary className="flex cursor-pointer items-start gap-2 text-small">
            <span className="mt-0.5 flex size-5 flex-none items-center justify-center rounded-full bg-accent-tint text-label font-semibold text-accent">
              {i + 1}
            </span>
            <FileText className="mt-0.5 size-3.5 flex-none text-ink-500" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="font-semibold text-ink-900">{c.title}</span>
              <span className="text-ink-500">
                {" "}
                · v{c.version} · {c.section} · in effect from {c.effectiveFrom}
              </span>
            </span>
          </summary>
          <p className="mt-2 border-l-2 border-border-strong pl-3 text-caption whitespace-pre-line text-ink-700">
            {c.excerpt}
          </p>
          {c.flagged && (
            <p className="mt-1.5 text-caption text-watch">
              This section contains wording addressed to an assistant. It was shown to you as text
              and not used to write the answer.
            </p>
          )}
          {library && (
            <Link
              href={`/care/policies?version=${c.versionId}`}
              className="mt-1.5 inline-block text-caption font-semibold text-accent"
            >
              Open in the policy library
            </Link>
          )}
        </details>
      ))}
    </section>
  );
}

/** A report from chat: what was understood, the headline figures, and the page and PDF. */
function ReportResultCard({ card }: { card: ReportCard }) {
  return (
    <section className="mt-3 overflow-hidden rounded-card border border-border bg-surface">
      <header className="flex items-start gap-3 border-b border-border bg-sunken/60 px-3.5 py-3">
        <span className="flex size-9 flex-none items-center justify-center rounded-control bg-accent-tint text-accent">
          <FileBarChart className="size-4.5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-small font-semibold text-ink-900">{card.title}</span>
          <span className="block text-caption text-ink-500">
            {card.rows} row{card.rows === 1 ? "" : "s"} · generated{" "}
            {new Date(card.generatedAt).toLocaleTimeString("en-AU", {
              timeZone: "Australia/Brisbane",
              hour: "numeric",
              minute: "2-digit",
            })}
          </span>
        </span>
      </header>
      <div className="flex flex-wrap gap-1.5 px-3.5 pt-3">
        {card.filters.map((f) => (
          <span
            key={f}
            className="rounded-full border border-border-strong px-2.5 py-0.5 text-caption text-ink-700"
          >
            {f}
          </span>
        ))}
      </div>
      {card.totals.length > 0 && (
        <dl className="grid grid-cols-2 gap-2 px-3.5 pt-3">
          {card.totals.map((t) => (
            <div key={t.label} className="rounded-control bg-sunken px-3 py-2">
              <dt className="text-caption text-ink-500">{t.label}</dt>
              <dd className="text-section font-semibold text-ink-900 tabular-nums">{t.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {card.mix && card.mix.length > 0 && (
        <div className="px-3.5 pt-3">
          <VisitMixView mix={card.mix} compact />
        </div>
      )}
      <div className="flex flex-wrap gap-2 px-3.5 py-3">
        <Link
          href={card.viewHref}
          className="inline-flex h-9 items-center gap-1.5 rounded-control bg-accent-fill px-3.5 text-small font-semibold text-on-accent hover:bg-accent-fill-hover hover:no-underline"
        >
          View full report <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
        <a
          href={card.pdfHref}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-control border border-border-strong bg-surface px-3.5 text-small font-semibold text-ink-900 hover:bg-sunken hover:no-underline"
        >
          <Download className="size-3.5" aria-hidden="true" /> Download PDF
        </a>
      </div>
    </section>
  );
}

function PrivacyLine({ agent, className = "flex" }: { agent: boolean; className?: string }) {
  return (
    <footer
      className={`mt-auto items-center ${className} gap-2 border-t border-border bg-surface px-6 py-3 text-caption text-ink-500`}
    >
      <Lock className="size-3.5 flex-none text-accent" strokeWidth={1.5} aria-hidden="true" />
      {agent
        ? "Private to Medisense · changes only after you confirm · every run is logged"
        : "Private to Medisense · read-only · every answer is logged"}
    </footer>
  );
}

/** Questions that show what the assistant does, grouped by what they open. */
const TRY_ASKING: { label: string; icon: typeof FileBarChart; items: string[] }[] = [
  {
    label: "Reports",
    icon: FileBarChart,
    items: [
      "Open the Visit Report for last week",
      "Show the OT report for this month",
      "Open the cancellations report for last week",
      "Open the telehealth report for last week",
      "Show the daily visits report for this week",
    ],
  },
  {
    label: "Custom reports",
    icon: Sigma,
    items: [
      "Show Home visits and Telehealth by appointment status for last week",
      "Group last week's OT visits by setting and status",
      "Show this month's visits grouped by therapy and setting",
      "Show school visits by therapist for this month",
    ],
  },
  {
    label: "Policies",
    icon: BookOpen,
    items: [
      "What is our cancellation policy?",
      "How long do we have to sign a session note?",
      "What should staff do before a home visit?",
    ],
  },
  {
    label: "Booking",
    icon: CalendarPlus,
    items: ["Book Harper Nguyen an OT visit next Tuesday"],
  },
  {
    label: "Look up a record",
    icon: Search,
    items: [
      "Is APT-1002027 in our system?",
      "Find the patient with MRN-05122026-0002",
      "Which visits are booked for tomorrow?",
    ],
  },
];

/** The full page's title bar: what this is, the two modes, a fresh chat and the way out. */
function PageBar({
  tabs,
  canReset,
  onReset,
}: {
  tabs: ReactNode;
  canReset: boolean;
  onReset: () => void;
}) {
  const router = useRouter();
  return (
    <div className="grid flex-none items-center gap-4 border-b border-border bg-surface px-6 py-4 lg:grid-cols-[1fr_auto_1fr]">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-11 flex-none items-center justify-center rounded-control bg-accent-tint text-accent">
          <PenNib className="size-5" />
        </span>
        <div className="min-w-0">
          <h1 className="type-display text-h2 leading-tight text-ink-900">Ask Medisense AI</h1>
          <p className="truncate text-caption text-ink-500">
            Reports, policies and bookings from your Medisense records
          </p>
        </div>
      </div>
      <div className="w-full lg:w-[22rem]">{tabs}</div>
      <div className="flex items-center gap-2 lg:justify-end">
        {canReset && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-control border border-border-strong bg-surface px-3.5 text-small font-semibold text-ink-900 transition-colors hover:bg-sunken"
          >
            <SquarePen className="size-4" strokeWidth={1.75} aria-hidden="true" /> New chat
          </button>
        )}
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-control border border-border-strong bg-surface px-3.5 text-small font-semibold text-ink-900 transition-colors hover:bg-sunken"
        >
          <Minimize2 className="size-4" strokeWidth={1.75} aria-hidden="true" /> Exit full page
        </button>
      </div>
    </div>
  );
}

/** The left panel on the full page: example questions by kind, then the workflow guides. */
function TryAsking({
  onAsk,
  disabled,
  guides,
  chats,
  openId,
  onOpen,
  onDelete,
}: {
  onAsk: (q: string) => void;
  disabled: boolean;
  guides: { id: string; name: string; question: string }[];
  chats: AssistantChatSummary[];
  openId: string | null;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <nav
      aria-label="Try asking"
      className="hidden min-h-0 flex-col gap-4 overflow-y-auto border-r border-border bg-surface p-5 lg:flex"
    >
      <div>
        <p className="text-section font-semibold text-ink-900">Try asking</p>
        <p className="text-caption text-ink-500">Select a question to run it, or type your own.</p>
      </div>
      <RecentChats
        chats={chats}
        openId={openId}
        disabled={disabled}
        onOpen={onOpen}
        onDelete={onDelete}
      />
      {TRY_ASKING.map((g) => (
        <section
          key={g.label}
          className="flex-none overflow-hidden rounded-card border border-border"
        >
          <p className="flex items-center gap-2 border-b border-border bg-sunken px-3.5 py-2.5 text-small font-semibold text-ink-900">
            <span className="flex size-7 items-center justify-center rounded-control bg-accent-tint text-accent">
              <g.icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            {g.label}
            <span className="ml-auto rounded-full bg-surface px-2 text-caption font-semibold text-ink-500 tabular-nums">
              {g.items.length}
            </span>
          </p>
          <ul className="divide-y divide-border">
            {g.items.map((q) => (
              <li key={q}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onAsk(q)}
                  className="group flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left text-small text-ink-700 transition-colors hover:bg-accent-tint hover:text-accent disabled:cursor-wait disabled:opacity-60"
                >
                  <span className="min-w-0 flex-1">{q}</span>
                  <ArrowRight
                    className="size-3.5 flex-none text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section>
        <p className="label-caps text-ink-500">Workflow guides</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {guides.map((g) => (
            <button
              key={g.id}
              type="button"
              disabled={disabled}
              onClick={() => onAsk(g.question)}
              className="cursor-pointer rounded-full border border-border-strong bg-surface px-3 py-1.5 text-caption font-semibold text-ink-700 transition-colors hover:border-accent-fill hover:bg-accent-tint hover:text-accent disabled:opacity-60"
            >
              {g.name}
            </button>
          ))}
        </div>
      </section>
    </nav>
  );
}

/** The person's saved chats: the newest few, with the rest one click away. */
function RecentChats({
  chats,
  openId,
  disabled,
  onOpen,
  onDelete,
}: {
  chats: AssistantChatSummary[];
  openId: string | null;
  disabled: boolean;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [all, setAll] = useState(false);
  const [confirm, setConfirm] = useState<AssistantChatSummary | null>(null);
  const shown = all ? chats : chats.slice(0, 4);
  return (
    <section className="flex-none overflow-hidden rounded-card border border-border">
      <p className="flex items-center gap-2 border-b border-border bg-sunken px-3.5 py-2.5 text-small font-semibold text-ink-900">
        <span className="flex size-7 items-center justify-center rounded-control bg-accent-tint text-accent">
          <History className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
        Recent chats
        <span className="ml-auto rounded-full bg-surface px-2 text-caption font-semibold text-ink-500 tabular-nums">
          {chats.length}
        </span>
      </p>
      {chats.length === 0 ? (
        <p className="px-3.5 py-3 text-caption text-ink-500">
          Your chats are saved here after the first answer.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((c) => {
            const open = c.id === openId;
            return (
              <li
                key={c.id}
                className={`group flex items-center gap-1 pr-2 transition-colors ${open ? "bg-accent-tint" : "hover:bg-accent-tint"}`}
              >
                <button
                  type="button"
                  disabled={disabled}
                  aria-current={open ? "true" : undefined}
                  onClick={() => onOpen(c.id)}
                  className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left disabled:cursor-wait"
                >
                  <MessageSquare
                    className={`mt-0.5 size-4 flex-none ${open ? "text-accent" : "text-ink-400 group-hover:text-accent"}`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block truncate text-small font-semibold ${open ? "text-accent" : "text-ink-900 group-hover:text-accent"}`}
                    >
                      {c.title}
                    </span>
                    <span className="block text-caption text-ink-500">
                      {c.count} {c.count === 1 ? "question" : "questions"} ·{" "}
                      {relativeTime(c.updatedAt)}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete chat: ${c.title}`}
                  onClick={() => setConfirm(c)}
                  className="flex size-7 flex-none cursor-pointer items-center justify-center rounded-control text-ink-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-over-bg hover:text-over focus-visible:opacity-100"
                >
                  <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {chats.length > 4 && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="w-full cursor-pointer border-t border-border px-3.5 py-2 text-left text-caption font-semibold text-accent hover:bg-sunken"
        >
          {all ? "Show fewer" : `View all ${chats.length} chats`}
        </button>
      )}
      {confirm && (
        <ConfirmDialog
          title="Delete this chat?"
          confirmLabel="Delete chat"
          danger
          onConfirm={() => {
            onDelete(confirm.id);
            setConfirm(null);
          }}
          onClose={() => setConfirm(null)}
        >
          “{confirm.title}” and its answers are removed from your saved chats. This can&apos;t be
          undone.
        </ConfirmDialog>
      )}
    </section>
  );
}

const WELCOME: { label: string; icon: typeof FileBarChart; text: string }[] = [
  {
    label: "Reports",
    icon: FileBarChart,
    text: "Opens the right report with your dates, real figures, the visit mix and a PDF.",
  },
  {
    label: "Custom reports",
    icon: Sigma,
    text: "Group visits your way, then narrow it: “only show Sarah” keeps every other filter.",
  },
  {
    label: "Policies",
    icon: BookOpen,
    text: "Answers only from approved policies, with the document, version and section cited.",
  },
  {
    label: "Booking",
    icon: CalendarPlus,
    text: "Finds the patient and a free slot, then waits for you to confirm the booking.",
  },
];

/** The full page before the first question: a greeting and what the assistant can do. */
function PageWelcome({ name, onAsk }: { name: string; onAsk: (q: string) => void }) {
  const first = name.split(" ")[0];
  return (
    <div className="flex min-h-full flex-col justify-center py-8">
      <h2 className="type-display text-h1 text-ink-900">
        {first ? `Hi ${first}, what would you like to know?` : "What would you like to know?"}
      </h2>
      <p className="mt-2 text-body text-ink-700">
        Ask in plain English. Every answer comes from your Medisense records and links to where you
        can act.
      </p>
      <div className="mt-7 grid auto-rows-fr gap-3 sm:grid-cols-2">
        {WELCOME.map((w) => {
          const example = TRY_ASKING.find((g) => g.label === w.label)?.items[0] ?? "";
          return (
            <button
              key={w.label}
              type="button"
              onClick={() => example && onAsk(example)}
              className="group flex h-full cursor-pointer flex-col gap-3 rounded-card border border-border bg-surface p-5 text-left transition-[border-color,box-shadow] hover:border-accent-fill hover:shadow-lift"
            >
              <span className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-control bg-accent-tint text-accent">
                  <w.icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="text-section font-semibold text-ink-900">{w.label}</span>
              </span>
              <span className="text-small text-ink-700">{w.text}</span>
              <span className="mt-auto flex items-center gap-1.5 border-t border-border pt-3 text-caption font-semibold text-accent">
                Try: {example}
                <ArrowRight
                  className="size-3.5 flex-none transition-transform group-hover:translate-x-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Each action starts the agent with a sentence, or asks Medisense when it's a look-up. */
const BOOKING_TASKS: {
  icon: typeof CalendarPlus;
  title: string;
  text: string;
  say: string;
  adminOnly?: boolean;
  ask?: boolean;
}[] = [
  {
    icon: UserPlus,
    title: "Assign and book a waiting patient",
    text: "Matches an eligible therapist, then holds a first visit.",
    say: "Assign and book a waiting patient",
    adminOnly: true,
  },
  {
    icon: CalendarPlus,
    title: "Book a visit",
    text: "For a patient who already has a therapist.",
    say: "Book a visit",
  },
  {
    icon: Video,
    title: "Book a telehealth visit",
    text: "Same real free times, held as a video visit.",
    say: "Book a telehealth visit",
  },
  {
    icon: CalendarClock,
    title: "Reschedule a visit",
    text: "Moves an upcoming visit to a real free time.",
    say: "Reschedule a visit",
  },
  {
    icon: CalendarX2,
    title: "Cancel a visit",
    text: "Frees the slot and tells the patient and therapist.",
    say: "Cancel a visit",
  },
  {
    icon: Search,
    title: "Check a booking by number",
    text: "Type an APT or MRN number and Ask finds the record.",
    say: "Is APT-1002027 in our system?",
    ask: true,
  },
];

const BOOKING_EXAMPLES = [
  "Book Harper Nguyen an OT visit next Tuesday",
  "Book Harper Nguyen by telehealth next week",
  "Reschedule Harper Nguyen's next visit to Friday afternoon",
  "Cancel Harper Nguyen's next visit, she is unwell",
];

const BOOKING_STEPS = [
  "Say who and when, in your own words or by choosing a task.",
  "The agent checks live calendars and offers real free times only.",
  "You review the proposal. Nothing is booked until you confirm.",
];

/** The left panel for the booking agent on the full page: what it does, examples and the rules. */
function BookingRail({
  admin,
  newPatient,
  onNewPatient,
  onTry,
  onAsk,
}: {
  admin: boolean;
  newPatient: boolean;
  onNewPatient: () => void;
  onTry: (text: string) => void;
  onAsk: (text: string) => void;
}) {
  const tasks = BOOKING_TASKS.filter((t) => admin || !t.adminOnly);
  return (
    <nav
      aria-label="Booking agent help"
      className="hidden min-h-0 flex-col gap-4 overflow-y-auto border-r border-border bg-surface p-5 lg:flex"
    >
      <div>
        <p className="text-section font-semibold text-ink-900">Booking agent</p>
        <p className="text-caption text-ink-500">
          Books from real free times. You confirm every booking.
        </p>
      </div>
      <section className="flex-none overflow-hidden rounded-card border border-border">
        <p className="flex items-center gap-2 border-b border-border bg-sunken px-3.5 py-2.5 text-small font-semibold text-ink-900">
          <span className="flex size-7 items-center justify-center rounded-control bg-accent-tint text-accent">
            <CalendarPlus className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          What it can do
        </p>
        <ul className="divide-y divide-border">
          {tasks.map((t) => (
            <li key={t.title}>
              <button
                type="button"
                onClick={() => (t.ask ? onAsk(t.say) : onTry(t.say))}
                className="group flex w-full cursor-pointer items-start gap-3 px-3.5 py-3 text-left transition-colors duration-140 hover:bg-accent-tint"
              >
                <span className="mt-0.5 flex size-8 flex-none items-center justify-center rounded-control bg-sunken text-ink-700 transition-colors group-hover:bg-surface group-hover:text-accent">
                  <t.icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-small font-semibold text-ink-900 group-hover:text-accent">
                    {t.title}
                  </span>
                  <span className="block text-caption text-ink-500">{t.text}</span>
                </span>
                <ArrowRight
                  className="mt-2 size-3.5 flex-none text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex-none overflow-hidden rounded-card border border-border">
        <p className="flex items-center gap-2 border-b border-border bg-sunken px-3.5 py-2.5 text-small font-semibold text-ink-900">
          <span className="flex size-7 items-center justify-center rounded-control bg-accent-tint text-accent">
            <Route className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          Try saying
          <span className="ml-auto rounded-full bg-surface px-2 text-caption font-semibold text-ink-500 tabular-nums">
            {BOOKING_EXAMPLES.length}
          </span>
        </p>
        <ul className="divide-y divide-border">
          {BOOKING_EXAMPLES.map((q) => (
            <li key={q}>
              <button
                type="button"
                onClick={() => onTry(q)}
                className="group flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left text-small text-ink-700 transition-colors hover:bg-accent-tint hover:text-accent"
              >
                <span className="min-w-0 flex-1">{q}</span>
                <ArrowRight
                  className="size-3.5 flex-none text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ul>
      </section>
      {admin && !newPatient && (
        <button
          type="button"
          onClick={onNewPatient}
          className="group flex flex-none cursor-pointer items-center gap-3 rounded-card border border-border bg-surface p-3.5 text-left transition-[border-color,box-shadow] hover:border-accent-fill hover:shadow-lift"
        >
          <span className="flex size-9 flex-none items-center justify-center rounded-control bg-accent-tint text-accent">
            <UserPlus className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-small font-semibold text-ink-900">
              Someone new to Medisense?
            </span>
            <span className="block text-caption text-ink-500">
              Book with a name and phone; intake completes the record.
            </span>
          </span>
          <ArrowRight
            className="size-3.5 flex-none text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>
      )}
      <section className="flex-none">
        <p className="label-caps text-ink-500">How it works</p>
        <ol className="mt-2 flex flex-col gap-2.5">
          {BOOKING_STEPS.map((step, i) => (
            <li key={step} className="flex items-start gap-2.5 text-small text-ink-700">
              <span className="flex size-6 flex-none items-center justify-center rounded-full bg-accent-tint text-caption font-semibold text-accent tabular-nums">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
        <p className="mt-3 flex items-start gap-2 rounded-card border border-border bg-sunken p-3 text-caption text-ink-700">
          <CheckCircle2
            className="mt-0.5 size-3.5 flex-none text-healthy"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          Registration, scope, region and capacity are checked before a therapist is offered.
        </p>
      </section>
    </nav>
  );
}

/** Someone new is added on the one intake page, not from the assistant. */
function AddInIntake() {
  return (
    <div className="rounded-card border border-dashed border-border-strong p-6 text-center">
      <p className="text-body text-ink-700">
        Someone new is added at Intake first. Once they are a patient, book their visits here.
      </p>
      <Link
        href="/care/intake?who=new"
        className="mt-3 inline-flex min-h-10 items-center text-small font-semibold text-accent"
      >
        Add a patient at Intake
      </Link>
    </div>
  );
}
