"use client";

import { useState } from "react";
import { Avatar } from "@/components/ui/premium";
import { cn } from "@/lib/cn";
import type { FamilyPatientDto } from "@/lib/live/family";
import { relativeTime } from "@/lib/live/time";
import type { ConversationDto } from "@/lib/live/types";
import { Empty, FlowHeader } from "@/features/admin-flow/ui";
import { ErrorNote, Skeleton } from "./bits";
import { ChatThread } from "./chat-thread";
import { useConversations } from "./conversations";

const OFFICE = "office";

/** The chats grouped by whose care they're about, with the person now open first. */
function byPerson(chats: ConversationDto[], ownId: string | null, activeId: string | null) {
  const groups = new Map<string, { id: string; name: string; chats: ConversationDto[] }>();
  for (const c of chats) {
    // By record, not name: two people in a family can share one.
    const id = c.kind === "direct" ? OFFICE : c.clientId;
    const name =
      id === OFFICE ? "Medisense office" : id === ownId ? "You" : (c.patientName ?? "You");
    const group = groups.get(id) ?? { id, name, chats: [] };
    group.chats.push(c);
    groups.set(id, group);
  }
  const rank = (id: string) => (id === activeId ? 0 : id === ownId ? 1 : id === OFFICE ? 3 : 2);
  return [...groups.values()].sort((a, b) => rank(a.id) - rank(b.id));
}

export function MessagesView({
  myId,
  patients,
  startWith,
}: {
  myId: string;
  patients: FamilyPatientDto[];
  /** The chat to open first, from a care team's Message button. */
  startWith: string | null;
}) {
  const chats = useConversations();
  const all = chats.data?.conversations ?? [];
  const ownId = patients.find((x) => x.relationship === "Self")?.clientId ?? null;
  const activeId = patients.find((x) => x.active)?.clientId ?? ownId;
  const groups = byPerson(all, ownId, activeId);
  const [who, setWho] = useState<string>("all");
  const shown = groups.filter((g) => who === "all" || g.id === who);
  const list = shown.flatMap((g) => g.chats);
  const [open, setOpen] = useState<string | null>(startWith);
  const current = list.find((c) => c.id === open) ?? list[0];
  const about = groups.find((g) => g.chats.some((c) => c.id === current?.id));
  const first = (name: string) => name.split(" ")[0] ?? name;
  const head = (
    <FlowHeader
      title="Messages"
      sub="Your care team replies in working hours, Monday to Friday, 9 am to 5 pm. For anything urgent call us on 07 3000 4100."
    />
  );
  if (chats.error && !chats.data) return <ErrorNote message={chats.error} onRetry={chats.reload} />;
  if (!chats.data) return <Skeleton className="h-96" />;
  if (all.length === 0)
    return (
      <div className="space-y-5">
        {head}
        <Empty>No conversations yet. A chat opens here once a therapist is matched.</Empty>
      </div>
    );
  return (
    <div className="space-y-5">
      {head}
      <div className="grid h-[70dvh] min-h-110 overflow-hidden rounded-card border border-border bg-surface md:grid-cols-[340px_minmax(0,1fr)]">
        <div className="flex min-h-0 flex-col border-b border-border md:border-r md:border-b-0">
          {groups.length > 1 ? (
            <div className="flex-none border-b border-border px-4 py-3">
              <p id="chats-about" className="mb-2 text-caption text-ink-500">
                Chats about
              </p>
              <div
                role="group"
                aria-labelledby="chats-about"
                className="no-scrollbar flex gap-1.5 overflow-x-auto p-0.5"
              >
                {[{ id: "all", name: "Everyone" }, ...groups].map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={who === o.id}
                    title={o.name}
                    onClick={() => {
                      setWho(o.id);
                      setOpen(null);
                    }}
                    className={cn(
                      "inline-flex h-11 flex-none cursor-pointer items-center rounded-full border px-3.5 text-small font-semibold whitespace-nowrap transition-colors md:h-9",
                      who === o.id
                        ? "border-accent-fill bg-accent-fill text-on-accent"
                        : "border-border-strong text-ink-700 hover:bg-canvas",
                    )}
                  >
                    {o.id === "all" || o.id === OFFICE ? o.name : first(o.name)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <h2 className="flex h-[66px] flex-none items-center border-b border-border px-4 text-section font-semibold text-ink-900">
              Your chats
            </h2>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {shown.map((g) => (
              <section key={g.id} aria-label={g.id === OFFICE ? g.name : `About ${g.name}`}>
                {groups.length > 1 && (
                  <h3 className="px-4 pt-4 pb-1.5 text-caption font-semibold text-ink-500">
                    {g.id === OFFICE ? g.name : g.name === "You" ? "About you" : `About ${g.name}`}
                  </h3>
                )}
                <ul>
                  {g.chats.map((c) => {
                    const on = c.id === current?.id;
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => setOpen(c.id)}
                          className={cn(
                            "relative flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors",
                            on ? "bg-accent-tint" : "hover:bg-canvas",
                          )}
                        >
                          <span className="rounded-full">
                            <Avatar name={c.title} size={40} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span className="truncate text-small font-semibold text-ink-900">
                                {c.title}
                              </span>
                              {c.lastAt && (
                                <span className="flex-none text-caption text-ink-500">
                                  {relativeTime(c.lastAt)}
                                </span>
                              )}
                            </span>
                            <span className="flex items-center justify-between gap-2">
                              <span className="truncate text-caption text-ink-500">
                                {c.lastMessage ?? c.subtitle}
                              </span>
                              {c.unread > 0 && (
                                <span className="grid h-5 min-w-5 flex-none place-items-center rounded-full bg-accent-fill px-1.5 text-caption font-semibold text-on-accent">
                                  {c.unread}
                                </span>
                              )}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </div>
        {current && (
          <section className="flex min-h-0 flex-col">
            <header className="flex h-[66px] flex-none items-center gap-3 border-b border-border px-5">
              <Avatar name={current.title} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-section font-semibold text-ink-900">
                  {current.title}
                </span>
                <span className="block truncate text-caption text-ink-500">
                  {current.subtitle}
                  {groups.length > 1 && about && about.id !== OFFICE
                    ? `, about ${about.name === "You" ? "you" : about.name}`
                    : ""}
                </span>
              </span>
            </header>
            <div className="flex min-h-0 flex-1 flex-col">
              <ChatThread key={current.id} conversationId={current.id} myId={myId} />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
