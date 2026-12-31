import {
  CalendarCheck2,
  CalendarX,
  ClipboardCheck,
  Inbox,
  MessageSquareText,
  MessageSquareX,
  Pencil,
  Repeat2,
  Shuffle,
  Smartphone,
  Stethoscope,
  UserCog,
  UserRoundSearch,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { hubOf, navigation } from "./navigation";

export type PageTone = "blue" | "teal" | "violet" | "orange" | "green";
export type PageLook = { icon: LucideIcon; tone: PageTone };

/** Pages the menu doesn't list, and pages whose own icon says more than the menu's. */
const own: Record<string, LucideIcon> = {
  "/care": UsersRound,
  "/care/intake": Inbox,
  "/care/intake/matching": UserRoundSearch,
  "/care/oversight": Stethoscope,
  "/care/operations/changes": Repeat2,
  "/care/operations/missed": CalendarX,
  "/care/operations/close-off": Pencil,
  "/care/operations/app-requests": Smartphone,
  "/care/operations/failed-texts": MessageSquareX,
  "/care/patient-requests": Inbox,
  "/care/daily-audit": ClipboardCheck,
  "/care/referrals/messages": MessageSquareText,
  "/care/referrals/automation": Shuffle,
  "/care/users": UserCog,
  "/therapist/schedule/close-off": CalendarCheck2,
};

const icons: [string, LucideIcon][] = [
  ...navigation
    .flatMap((g) => g.items)
    .filter((i) => !own[i.href] && !i.href.startsWith("/mobile"))
    .map((i): [string, LucideIcon] => [i.href, i.icon]),
  ...Object.entries(own),
];

/** One colour for a whole section, so a colour always means the same place. */
const tones: [string, PageTone][] = [
  ["/admin/home", "blue"],
  ["/care", "green"],
  ["/care/operations", "orange"],
  ["/care/messages", "blue"],
  ["/care/intake", "teal"],
  ["/care/oversight", "violet"],
  ["/care/schedule", "blue"],
  ["/care/therapists", "teal"],
  ["/care/funding", "green"],
  ["/care/reports", "violet"],
  ["/care/users", "orange"],
  ["/therapist/home", "orange"],
  ["/therapist/schedule", "blue"],
  ["/therapist/patients", "green"],
  ["/therapist/documentation", "teal"],
  ["/therapist/records", "violet"],
  ["/therapist/coordination", "orange"],
  ["/therapist/progress", "violet"],
  ["/telehealth", "teal"],
];

/** The entry for a page: its own, or the closest one above it. */
function closest<T>(list: [string, T][], pathname: string): T | null {
  let best: { value: T; length: number } | null = null;
  for (const [href, value] of list)
    if ((pathname === href || pathname.startsWith(`${href}/`)) && href.length > (best?.length ?? 0))
      best = { value, length: href.length };
  return best?.value ?? null;
}

/** The icon and colour beside a page's heading, from its address, so no page can forget them. */
export function pageLook(pathname: string): PageLook | null {
  const icon = closest(icons, pathname);
  if (!icon) return null;
  return { icon, tone: closest(tones, hubOf(pathname) ?? pathname) ?? "blue" };
}
