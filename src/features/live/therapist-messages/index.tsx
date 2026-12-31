"use client";

import { Briefcase, Home, Plus, Search, User, Users } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, useNow, useResource } from "@/lib/live/client";
import type { ThreadContextDto, ThreadDto, ThreadKind, ThreadPersonDto } from "@/lib/live/messages";
import { shortDate, timeOfDay } from "@/lib/live/time";
import { EmptyNote, ErrorNote, Skeleton } from "../bits";
import { ContextPanel } from "./panel";
import { Thread } from "./thread";

export const kindIcon: Record<ThreadKind, typeof User> = {
  patient: User,
  family: Home,
  coordinator: Briefcase,
  team: Users,
};

const filters = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "family", label: "Families" },
  { id: "coordinator", label: "Coordinators" },
  { id: "team", label: "Team" },
] as const;
type Filter = (typeof filters)[number]["id"];

/** Time today, "Yesterday", a weekday this week, else the date. */
function when(at: string, now: number) {
  const day = shortDate(at);
  if (day === shortDate(new Date(now))) return timeOfDay(at).replace(/ (am|pm)$/, "");
  if (day === shortDate(new Date(now - 86_400_000))) return "Yesterday";
  return now - new Date(at).getTime() < 6 * 86_400_000 ? day.split(/[ ,]/)[0] : day;
}

/** Screen 7: a therapist's conversations, the chat and the patient it's about. */
export function TherapistMessages({ myId, myName }: { myId: string; myName: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const now = useNow() ?? 0;
  const list = useResource<{ threads: ThreadDto[] }>(
    "/api/care/therapist/messages",
    (e) => e.type === "message" || e.type === "read" || e.type === "care",
  );
  const threads = list.data?.threads ?? [];
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const chosen = params.get("c");
  const needs = threads.filter((t) => t.needsReply);
  const selected = chosen ?? (needs[0] ?? threads[0])?.id ?? null;
  const current = threads.find((t) => t.id === selected);
  const context = useResource<ThreadContextDto>(
    current ? `/api/care/therapist/messages/${current.id}` : null,
    (e) => e.type === "care" || e.type === "message",
  );
  const unread = threads.filter((t) => t.unread > 0).length;
  const q = query.trim().toLowerCase();
  const shown = threads.filter(
    (t) =>
      (filter === "all" || (filter === "unread" ? t.unread > 0 : t.kind === filter)) &&
      (!q || `${t.name} ${t.link} ${t.lastMessage ?? ""}`.toLowerCase().includes(q)),
  );
  const groups = [
    { label: `Needs reply · ${shown.filter((t) => t.needsReply).length}`, needs: true },
    { label: "Recent", needs: false },
  ].map((g) => ({ ...g, rows: shown.filter((t) => t.needsReply === g.needs) }));
  const open = (id: string) => router.replace(`/messages?c=${id}`, { scroll: false });

  return (
    <div className="flex h-[calc(100dvh-var(--topbar-h)-2.75rem)] min-h-140 flex-col gap-4">
      <header>
        <PageTitle className="text-title font-bold text-ink-900">Messages</PageTitle>
        <p className="text-caption text-ink-500">
          Families, coordinators and your team · every message saves to the patient record
        </p>
      </header>

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_300px]">
        <aside
          aria-label="Conversations"
          className={cn(
            "flex min-h-0 flex-col overflow-hidden rounded-card border border-border bg-surface",
            chosen && "hidden md:flex",
          )}
        >
          <div className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-section font-semibold">Messages</h2>
              <Button size="sm" variant="primary" onClick={() => setPicking(true)}>
                <Plus className="size-4" aria-hidden="true" />
                New
              </Button>
            </div>
            <label className="flex h-10 items-center gap-2 rounded-control border border-border-strong px-3 focus-within:border-accent focus-within:shadow-focus">
              <Search className="size-4 text-ink-500" aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search people or patients"
                placeholder="Search people or patients"
                className="min-w-0 flex-1 bg-transparent text-small outline-none placeholder:text-ink-500"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {filters.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "h-8 cursor-pointer rounded-full border px-3 text-caption font-semibold",
                    filter === f.id
                      ? "border-select bg-select text-on-select"
                      : "border-border-strong text-ink-700 hover:bg-sunken",
                  )}
                >
                  {f.label}
                  {f.id === "unread" && unread > 0 ? ` ${unread}` : ""}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {list.error && !list.data ? (
              <div className="p-3">
                <ErrorNote message={list.error} onRetry={list.reload} />
              </div>
            ) : !list.data ? (
              <div className="flex flex-col gap-2 p-3" aria-busy="true">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            ) : shown.length === 0 ? (
              <div className="p-3">
                <EmptyNote title="Nothing here.">
                  Try another filter, or start a conversation with New.
                </EmptyNote>
              </div>
            ) : (
              groups
                .filter((g) => g.rows.length > 0)
                .map((g) => (
                  <section key={g.label} aria-label={g.label}>
                    <h3 className="border-b border-border px-4 pt-3 pb-1.5 label-caps text-ink-500">
                      {g.label}
                    </h3>
                    <ul className="divide-y divide-border">
                      {g.rows.map((t) => (
                        <ThreadRow
                          key={t.id}
                          thread={t}
                          now={now}
                          selected={selected === t.id}
                          onSelect={() => open(t.id)}
                        />
                      ))}
                    </ul>
                  </section>
                ))
            )}
          </div>
        </aside>

        <section
          aria-label="Conversation"
          className={cn(
            "flex min-h-0 flex-col overflow-hidden rounded-card border border-border bg-surface",
            !chosen && "hidden md:flex",
          )}
        >
          {current ? (
            <Thread
              key={current.id}
              thread={current}
              context={context.data}
              myId={myId}
              myName={myName}
              onBack={() => router.replace("/messages")}
              onDetails={() => setPanelOpen(true)}
              onChanged={() => {
                context.reload();
                list.reload();
              }}
            />
          ) : (
            <p className="m-auto p-6 text-small text-ink-500">
              {list.data ? "Choose a conversation." : "Loading…"}
            </p>
          )}
        </section>

        <aside
          aria-label="Patient"
          className="hidden min-h-0 overflow-y-auto rounded-card border border-border bg-surface p-4 xl:block"
        >
          {current && (
            <ContextPanel
              key={current.id}
              thread={current}
              context={context.data}
              error={context.error}
              onChanged={context.reload}
            />
          )}
        </aside>
      </div>

      {panelOpen && current && (
        <Sheet title="Patient" onClose={() => setPanelOpen(false)}>
          <ContextPanel
            thread={current}
            context={context.data}
            error={context.error}
            onChanged={context.reload}
          />
        </Sheet>
      )}
      {picking && (
        <NewThread
          onClose={() => setPicking(false)}
          onOpen={(id) => {
            setPicking(false);
            setFilter("all");
            list.reload();
            open(id);
          }}
        />
      )}
    </div>
  );
}

function ThreadRow({
  thread: t,
  now,
  selected,
  onSelect,
}: {
  thread: ThreadDto;
  now: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const Icon = kindIcon[t.kind];
  return (
    <li>
      <button
        type="button"
        aria-current={selected || undefined}
        onClick={onSelect}
        className={cn(
          "flex w-full cursor-pointer items-start gap-3 border-l-3 px-4 py-3 text-left hover:bg-sunken",
          selected ? "border-accent-fill bg-accent-tint" : "border-transparent",
        )}
      >
        <span className="relative flex-none">
          <Avatar name={t.name} size={38} kind={t.kind === "team" ? "staff" : "patient"} />
          <span className="absolute -right-1 -bottom-1 flex size-4.5 items-center justify-center rounded-full border border-border bg-surface text-ink-700">
            <Icon className="size-3" aria-hidden="true" />
            <span className="sr-only">{t.kind}</span>
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-small font-semibold">{t.name}</span>
            {t.lastAt && (
              <span className="flex-none text-caption text-ink-500">{when(t.lastAt, now)}</span>
            )}
            {t.unread > 0 && (
              <span className="flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-accent-fill px-1.5 text-caption font-semibold text-on-accent">
                <span className="sr-only">Unread: </span>
                {t.unread}
              </span>
            )}
          </span>
          <span className="block truncate text-caption text-ink-500">{t.link}</span>
          <span
            className={cn(
              "block truncate text-small",
              t.unread ? "font-semibold text-ink-900" : "text-ink-700",
            )}
          >
            {t.lastMessage ?? "No messages yet"}
          </span>
        </span>
      </button>
    </li>
  );
}

function NewThread({ onClose, onOpen }: { onClose: () => void; onOpen: (id: string) => void }) {
  const { data, error, reload } = useResource<{ people: ThreadPersonDto[] }>(
    "/api/care/therapist/messages/people",
  );
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const q = query.trim().toLowerCase();
  const shown = (data?.people ?? []).filter(
    (p) => !q || `${p.name} ${p.detail}`.toLowerCase().includes(q),
  );

  async function start(p: ThreadPersonDto) {
    if (p.conversationId) return onOpen(p.conversationId);
    setBusy(p.key);
    try {
      const { id } = await api<{ id: string }>("/api/care/therapist/messages/people", {
        body: { key: p.key },
      });
      onOpen(id);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't open the chat.", { tone: "error" });
      setBusy(null);
    }
  }

  return (
    <Sheet
      title="New conversation"
      description="Your patients, their family and coordinators, and your team."
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search people or patients"
          placeholder="Search people or patients"
          className="h-10 rounded-control border border-border-strong bg-surface px-3 text-small outline-none focus:border-accent focus:shadow-focus"
        />
        {error && !data ? (
          <ErrorNote message={error} onRetry={reload} />
        ) : !data ? (
          <Skeleton className="h-40" />
        ) : shown.length === 0 ? (
          <EmptyNote title="Nobody matches.">Try another name.</EmptyNote>
        ) : (
          <ul className="divide-y divide-border rounded-card border border-border">
            {shown.map((p) => {
              const Icon = kindIcon[p.kind];
              return (
                <li key={p.key}>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void start(p)}
                    className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left hover:bg-sunken disabled:cursor-wait"
                  >
                    <Icon className="size-4 flex-none text-ink-500" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-small font-semibold">{p.name}</span>
                      <span className="block truncate text-caption text-ink-500">{p.detail}</span>
                    </span>
                    <span className="flex-none text-caption font-semibold text-accent">
                      {busy === p.key ? "Opening…" : p.conversationId ? "Open" : "Message"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
