import {
  CalendarCheck,
  ClipboardList,
  LogOut,
  MessagesSquare,
  Phone,
  Target,
  type LucideIcon,
} from "lucide-react";
import type { NoteKind } from "@/lib/live/docs";

/** One icon and one tint per kind of note, so the list can be scanned without reading. */
export const kindLook: Record<NoteKind, { icon: LucideIcon; tone: string }> = {
  session: { icon: CalendarCheck, tone: "bg-healthy-bg text-healthy" },
  assessment: { icon: ClipboardList, tone: "bg-program-ndis-bg text-program-ndis" },
  review: { icon: Target, tone: "bg-watch-bg text-watch" },
  discharge: { icon: LogOut, tone: "bg-tag-neutral text-ink-700" },
  contact: { icon: Phone, tone: "bg-available-bg text-available" },
  conference: { icon: MessagesSquare, tone: "bg-tag-neutral text-ink-700" },
};

export function KindIcon({ kind }: { kind: NoteKind }) {
  const Icon = kindLook[kind].icon;
  return <Icon className="size-4 flex-none" aria-hidden="true" />;
}
