"use client";

import { useEffect, useRef, useState } from "react";
import { resolveQuestion } from "@/components/shell/assistant-panel";
import {
  AppCard,
  AppList,
  AppRow,
  AppScreen,
  AppSection,
  AppWebView,
  Glyph,
  IconBadge,
} from "@/features/mobile/ui";
import { cn } from "@/lib/cn";
import type { Answer } from "@/lib/knowledge/state";

const bone = "animate-pulse motion-reduce:animate-none";
const myBubble =
  "ml-10 self-end rounded-card rounded-br-sm bg-accent-fill px-4 py-2.5 text-body font-semibold text-on-accent";

/**
 * Ask Medisense inside an app: the same assistant as the website's top bar, answering from the
 * records the signed-in person can see. Opened from the floating AI bubble; render it only while
 * AI is on. Links in an answer open the page inside the app.
 */
export function AskMedisenseScreen({
  suggestions,
  placeholder,
  onClose,
}: {
  suggestions: string[];
  placeholder: string;
  onClose: () => void;
}) {
  const [turns, setTurns] = useState<{ q: string; a: Answer | null }[]>([]);
  const [text, setText] = useState("");
  const [page, setPage] = useState<{ title: string; href: string } | null>(null);
  const busy = turns.some((t) => !t.a);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  async function send(q: string) {
    if (!q.trim() || busy) return;
    setTurns((t) => [...t, { q, a: null }]);
    const r = await resolveQuestion(q);
    setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, a: r.answer } : x)));
  }

  return (
    <>
      <AppScreen
        title="Ask Medisense"
        eyebrow="Medisense AI"
        onClose={onClose}
        footer={
          <div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(text.trim());
                setText("");
              }}
              className="flex items-center gap-2 rounded-full bg-surface p-1.5 pl-5 shadow-lift focus-within:outline-2 focus-within:outline-accent"
            >
              <input
                aria-label="Message"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={placeholder}
                className="h-10 min-w-0 flex-1 bg-transparent text-app-body text-ink-900 outline-none placeholder:text-ink-500 focus-visible:shadow-none"
              />
              <button
                type="submit"
                aria-label="Send"
                disabled={!text.trim() || busy}
                className="flex size-10 flex-none cursor-pointer items-center justify-center rounded-full bg-accent-fill text-on-accent transition-transform duration-140 active:scale-95 disabled:opacity-40"
              >
                <Glyph icon="send" size={18} />
              </button>
            </form>
            <p className="mt-1.5 text-center text-caption text-ink-500">
              AI can make mistakes. Check before acting.
            </p>
          </div>
        }
      >
        {turns.length === 0 && (
          <div className="flex flex-col gap-6">
            <AppCard>
              <div className="flex items-start gap-3">
                <IconBadge icon="question" tone="accent" size={44} />
                <div className="min-w-0 flex-1">
                  <p className="type-app-row text-ink-900">Ask in your own words</p>
                  <p className="mt-1 text-body text-ink-700">
                    Answers come from your Medisense records, with a link to where you act.
                  </p>
                </div>
              </div>
            </AppCard>
            <AppSection title="Try asking">
              <AppList>
                {suggestions.map((q) => (
                  <AppRow
                    key={q}
                    icon="question"
                    tone="accent"
                    title={q}
                    titleLines={2}
                    trailing={<Glyph icon="next" size={16} className="text-ink-400" />}
                    onClick={() => void send(q)}
                  />
                ))}
              </AppList>
            </AppSection>
          </div>
        )}
        <div aria-live="polite" className="flex flex-col gap-4">
          {turns.map((t, i) => (
            <div key={i} className="flex flex-col gap-2">
              <p className={myBubble}>{t.q}</p>
              {!t.a ? (
                <div
                  role="status"
                  className="rounded-card border border-dashed border-draft-rule bg-draft p-4"
                >
                  <span className={cn("block h-3 w-3/5 rounded-tag bg-sunken", bone)} />
                  <span className={cn("mt-2 block h-3 w-full rounded-tag bg-sunken", bone)} />
                  <span className="mt-2 block text-caption text-ink-500">
                    Reading your records…
                  </span>
                </div>
              ) : (
                <article className="rounded-card bg-surface p-4 shadow-lift">
                  <p className="flex items-center gap-1 text-caption font-bold text-accent">
                    <Glyph icon="ask" size={14} />
                    Medisense AI
                  </p>
                  <h3 className="mt-1 type-app-row text-ink-900">{t.a.title}</h3>
                  <p className="mt-1 text-body text-ink-700">{t.a.intro}</p>
                  {t.a.items.length > 0 && (
                    <ol className="mt-2 flex flex-col gap-1">
                      {t.a.items.slice(0, 6).map((it, n) => (
                        <li key={`${n}-${it.label}`}>
                          <button
                            type="button"
                            disabled={!it.href}
                            onClick={() => it.href && setPage({ title: it.label, href: it.href })}
                            className="flex w-full items-start gap-3 rounded-control px-1.5 py-2 text-left enabled:cursor-pointer enabled:hover:bg-sunken"
                          >
                            <span className="flex size-6 flex-none items-center justify-center rounded-full bg-accent-tint text-caption font-bold text-accent">
                              {n + 1}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-body font-semibold text-ink-900">
                                {it.label}
                              </span>
                              {it.detail && (
                                <span className="block text-small text-ink-500">{it.detail}</span>
                              )}
                            </span>
                            {it.href && (
                              <Glyph icon="next" size={16} className="mt-1 text-accent" />
                            )}
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                  <p className="mt-3 border-t border-border pt-3 text-caption text-ink-500">
                    AI answer. Check before acting; a person makes every decision.
                  </p>
                </article>
              )}
            </div>
          ))}
        </div>
        <div ref={end} aria-hidden="true" className="h-4" />
      </AppScreen>
      {page && <AppWebView title={page.title} href={page.href} onClose={() => setPage(null)} />}
    </>
  );
}
