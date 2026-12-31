import { canOpenPage, type PageAccess } from "@/lib/permissions/pages";
import {
  ChartColumn,
  UserCog,
  IdCard,
  CalendarOff,
  Timer,
  CircleUserRound,
  Landmark,
  Stethoscope,
  UserPlus,
  MessagesSquare,
  BellRing,
  Briefcase,
  CalendarClock,
  CalendarRange,
  CalendarDays,
  ChartLine,
  ChartPie,
  ClipboardList,
  Target,
  CalendarCheck,
  CalendarCheck2,
  Activity,
  Layers,
  UsersRound,
  TrendingUp,
  FileSignature,
  Contact,
  FileText,
  FileInput,
  ListChecks,
  ArrowLeftRight,
  Building2,
  Tablet,
  Video,
  Flag,
  History,
  Mic,
  Hospital,
  Receipt,
  FormInput,
  Map as MapIcon,
  LayoutDashboard,
  Lock,
  Smartphone,
  UserCheck,
  Users,
  Workflow,
  BookMarked,
  ClipboardCheck,
  Shuffle,
  Settings,
  type LucideIcon,
  BotMessageSquare,
  Sun,
  ChartColumnBig,
  Inbox,
  ShieldCheck,
  Wallet,
} from "lucide-react";

export type Role = "Leadership" | "Admin" | "Supervisor" | "Clinician";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  /** Roles that see this page in the sidebar. Pages stay reachable from links. */
  roles: Role[];
};

const L: Role = "Leadership";
const A: Role = "Admin";
const S: Role = "Supervisor";
const C: Role = "Clinician";

export const navigation: { group: string; items: NavItem[] }[] = [
  {
    group: "Organisation",
    items: [
      { href: "/admin/home", label: "Dashboard", icon: LayoutDashboard, roles: [L, A] },
      { href: "/since-yesterday", label: "Since yesterday", icon: History, roles: [L] },
      { href: "/before-after", label: "Before and after", icon: ArrowLeftRight, roles: [L] },
      { href: "/team-capacity", label: "Team capacity", icon: Users, roles: [L, S] },
      { href: "/analytics", label: "AI insights", icon: ChartLine, roles: [L, S] },
      {
        href: "/patients-requiring-attention",
        label: "Patients to review",
        icon: Flag,
        badge: 14,
        roles: [L, A, S],
      },
    ],
  },
  {
    group: "Live care",
    items: [
      { href: "/care", label: "Patients", icon: UserPlus, roles: [L, A] },
      { href: "/care/therapists", label: "Therapists", icon: Stethoscope, roles: [L, A] },
      { href: "/care/schedule", label: "Scheduling", icon: CalendarRange, roles: [L, A] },
      {
        href: "/care/schedule/resources",
        label: "Rooms and leave",
        icon: CalendarOff,
        roles: [L, A],
      },
      { href: "/care/schedule/reminders", label: "Reminders", icon: BellRing, roles: [L, A] },
      {
        href: "/care/schedule/exceptions",
        label: "Clashes and history",
        icon: Flag,
        roles: [L, A],
      },
      { href: "/care/funding", label: "Plans and agreements", icon: Landmark, roles: [L, A] },
      { href: "/care/billing", label: "Billing and payments", icon: Receipt, roles: [L, A] },
      { href: "/care/hr", label: "People and HR", icon: IdCard, roles: [L, A] },
      { href: "/care/hr/timesheets", label: "Timesheets", icon: Timer, roles: [L, A] },
      { href: "/care/hr/pay", label: "Pay rates", icon: Wallet, roles: [L, A] },
      { href: "/care/operations", label: "Work and approvals", icon: Workflow, roles: [L, A] },
      { href: "/care/audits", label: "Live check", icon: ClipboardCheck, roles: [L, A] },
      {
        href: "/care/system-stats",
        label: "System stats",
        icon: ChartPie,
        roles: [L, A],
      },
      {
        href: "/care/system-audit",
        label: "Compare dates",
        icon: ChartColumnBig,
        roles: [L, A],
      },
      {
        href: "/care/referrals/automation",
        label: "Intake rules",
        icon: Shuffle,
        roles: [L, A],
      },
      { href: "/care/policies", label: "Policies", icon: BookMarked, roles: [L, A] },
      { href: "/care/records", label: "Clinical records", icon: FileText, roles: [L, A] },
      { href: "/care/intake", label: "Intake", icon: Inbox, roles: [L, A] },
      { href: "/care/oversight", label: "Clinical oversight", icon: ShieldCheck, roles: [L, A] },
      { href: "/care/assessments", label: "Assessments", icon: ClipboardList, roles: [L, A] },
      { href: "/care/plans", label: "Treatment plans", icon: Target, roles: [L, A] },
      {
        href: "/care/sessions",
        label: "Sessions and notes",
        icon: CalendarCheck,
        roles: [L, A],
      },
      { href: "/care/documentation", label: "Documentation", icon: FileSignature, roles: [L, A] },
      { href: "/care/progress", label: "Progress and reports", icon: TrendingUp, roles: [L, A] },
      { href: "/care/coordination", label: "Tasks", icon: Workflow, roles: [L, A] },
      { href: "/therapist/records", label: "Clinical work", icon: FileText, roles: [C] },
      { href: "/therapist/assessments", label: "Assessments", icon: ClipboardList, roles: [C] },
      { href: "/therapist/plans", label: "Treatment plans", icon: Target, roles: [C] },
      { href: "/therapist/sessions", label: "My sessions", icon: CalendarCheck, roles: [C] },
      {
        href: "/therapist/documentation",
        label: "My documentation",
        icon: FileSignature,
        roles: [C],
      },
      { href: "/therapist/progress", label: "Progress and reports", icon: TrendingUp, roles: [C] },
      { href: "/therapist/ai", label: "AI assistants", icon: BotMessageSquare, roles: [C] },
      {
        href: "/therapist/coordination",
        label: "Tasks",
        icon: Workflow,
        roles: [C],
      },
      { href: "/care/reports", label: "Reports and analytics", icon: ChartColumn, roles: [L, A] },
      { href: "/care/reports/sample", label: "Sample report", icon: FileText, roles: [L, A] },
      {
        href: "/care/reports/system/types",
        label: "Appointment type reports",
        icon: Layers,
        roles: [L, A],
      },
      {
        href: "/care/reports/system/therapy",
        label: "Therapy service reports",
        icon: Activity,
        roles: [L, A],
      },
      {
        href: "/care/reports/system/patients",
        label: "Patient reports",
        icon: UsersRound,
        roles: [L, A],
      },
      {
        href: "/care/reports/system/therapists",
        label: "Therapist reports",
        icon: Stethoscope,
        roles: [L, A],
      },
      {
        href: "/care/reports/system/visits",
        label: "Visit reports",
        icon: CalendarCheck2,
        roles: [L, A],
      },
      { href: "/care/ai-agent", label: "Work agent", icon: BotMessageSquare, roles: [L, A] },
      { href: "/care/ai-oversight", label: "AI oversight", icon: BotMessageSquare, roles: [L, A] },
      { href: "/care/users", label: "Users and roles", icon: UserCog, roles: [A] },
      { href: "/therapist/home", label: "Today", icon: Sun, roles: [C] },
      { href: "/therapist/patients", label: "Patients", icon: Contact, roles: [C] },
      { href: "/therapist/workspace", label: "My workspace", icon: Briefcase, roles: [C] },
      { href: "/therapist/tasks", label: "Operations tasks", icon: ListChecks, roles: [C] },
      { href: "/therapist/reports", label: "My reports", icon: ChartColumn, roles: [C] },
      { href: "/therapist/schedule", label: "My schedule", icon: CalendarRange, roles: [C] },
      { href: "/therapist", label: "My new patients", icon: BellRing, roles: [C] },
      { href: "/messages", label: "Messages", icon: MessagesSquare, roles: [C] },
      { href: "/care/messages", label: "Messages", icon: MessagesSquare, roles: [L, A] },
      {
        href: "/telehealth/recordings",
        label: "Telehealth recordings",
        icon: Video,
        roles: [L, A, C],
      },
      { href: "/profile", label: "My profile", icon: CircleUserRound, roles: [L, A, S, C] },
    ],
  },
  {
    group: "Intake & Admin",
    items: [
      { href: "/intake", label: "AI referrals", icon: FileInput, badge: 7, roles: [L, A] },
      { href: "/forms", label: "AI forms", icon: FormInput, roles: [L, A] },
    ],
  },
  {
    group: "Clinical",
    items: [
      { href: "/my-day", label: "My day", icon: CalendarDays, roles: [C] },
      { href: "/sessions/oliver-grant", label: "AI session note", icon: Mic, roles: [C] },
      { href: "/patients", label: "Patients", icon: Contact, roles: [L, A, S, C] },
      { href: "/schedule", label: "Schedule", icon: CalendarClock, roles: [L, A, S, C] },
      { href: "/telehealth", label: "Telehealth", icon: Video, roles: [L, S, C] },
      { href: "/caseloads/sarah-thompson", label: "Caseloads", icon: Briefcase, roles: [L, S] },
      { href: "/supervision/sarah-thompson", label: "AI briefs", icon: UserCheck, roles: [L, S] },
    ],
  },
  {
    group: "AI workspace",
    items: [
      {
        href: "/case-notes/mia-robinson",
        label: "AI notes",
        icon: FileText,
        badge: 5,
        roles: [L, S, C],
      },
      { href: "/reports", label: "AI reports", icon: ClipboardList, roles: [L, A, S, C] },
      { href: "/admin-insights", label: "Admin insights", icon: ChartPie, roles: [L] },
    ],
  },
  {
    group: "Platform",
    items: [
      { href: "/portal", label: "Family Portal", icon: Smartphone, roles: [L, C] },
      { href: "/settings", label: "Security & Integrations", icon: Lock, roles: [L] },
      { href: "/roadmap", label: "Roadmap", icon: MapIcon, roles: [L] },
    ],
  },
  {
    group: "Mobile apps",
    items: [
      { href: "/mobile/staff", label: "Admin app", icon: Tablet, roles: [L, A] },
      { href: "/mobile/family", label: "Family app", icon: Smartphone, roles: [L, C] },
      { href: "/mobile/patient", label: "Patient app", icon: Smartphone, roles: [L, A, C] },
      { href: "/mobile/therapist", label: "Therapist app", icon: Smartphone, roles: [L, A, C] },
    ],
  },
  {
    group: "Business",
    items: [
      { href: "/billing", label: "Billing and claims", icon: Receipt, roles: [L, A] },
      { href: "/hospital", label: "Hospital operations", icon: Hospital, roles: [L] },
      { href: "/erp", label: "ERP", icon: Building2, roles: [L] },
    ],
  },
];

/** An entry can rename a page for one role's menu, e.g. "Patients" for the clinical records. */
type Entry = string | { href: string; label: string; icon?: LucideIcon };
type Section = {
  group: string;
  hrefs: Entry[];
  live?: boolean;
  /** Folded until opened: the pages that are still there but not part of the everyday work. */
  more?: boolean;
  /** Sits at the foot of the menu, apart from the everyday work (audits and settings). */
  bottom?: boolean;
};

const roleLayouts: Partial<Record<Role, Section[]>> = {
  Clinician: [
    // Eight everyday places. Everything else stays one click away under More.
    {
      group: "My work",
      live: true,
      hrefs: [
        "/therapist/home",
        { href: "/therapist/schedule", label: "Schedule" },
        "/therapist/patients",
        { href: "/therapist/documentation", label: "Notes", icon: FileText },
        { href: "/therapist/records", label: "Clinical", icon: Stethoscope },
        { href: "/therapist/coordination", label: "Tasks", icon: ListChecks },
        "/messages",
      ],
    },
    {
      group: "More",
      live: true,
      more: true,
      hrefs: [
        { href: "/therapist/progress", label: "Reports", icon: ChartColumn },
        "/therapist/ai",
        "/telehealth/recordings",
        "/mobile/therapist",
        "/mobile/patient",
      ],
    },
    { group: "My work", hrefs: ["/my-day", "/sessions/oliver-grant"] },
    { group: "AI workspace", hrefs: ["/case-notes/mia-robinson", "/reports"] },
    { group: "Clinical", hrefs: ["/patients", "/schedule", "/telehealth"] },
    { group: "Platform", hrefs: ["/portal"] },
    { group: "Mobile apps", hrefs: ["/mobile/family"] },
  ],
  Admin: [
    // Eleven places, in the order of the working day. Each opens a section whose pages are tabs
    // across its top (`hubs` below).
    {
      group: "Home",
      live: true,
      hrefs: [
        "/admin/home",
        { href: "/care/operations", label: "Work & approvals" },
        "/care/messages",
      ],
    },
    {
      group: "Patients",
      live: true,
      hrefs: [
        { href: "/care/intake", label: "Intake & matching" },
        "/care",
        { href: "/care/oversight", label: "Clinical", icon: Stethoscope },
      ],
    },
    {
      group: "Team",
      live: true,
      hrefs: [
        { href: "/care/schedule", label: "Calendar", icon: CalendarDays },
        { href: "/care/therapists", label: "Therapists", icon: UsersRound },
      ],
    },
    {
      group: "Business",
      live: true,
      hrefs: [
        { href: "/care/funding", label: "Funding & billing", icon: Wallet },
        { href: "/care/reports", label: "Reports" },
      ],
    },
    {
      group: "Settings",
      live: true,
      bottom: true,
      hrefs: [{ href: "/care/users", label: "Settings", icon: Settings }],
    },
    // The mobile apps sit in the header (AppLinks in top-bar.tsx), not in this menu.
    { group: "Admin", hrefs: ["/intake", "/forms"] },
    { group: "Clinical", hrefs: ["/patients-requiring-attention", "/patients", "/schedule"] },
    { group: "AI workspace", hrefs: ["/reports"] },
    { group: "Business", hrefs: ["/billing"] },
  ],
  Supervisor: [
    {
      group: "AI workspace",
      hrefs: ["/supervision/sarah-thompson", "/case-notes/mia-robinson", "/reports"],
    },
    {
      group: "Team",
      hrefs: [
        "/team-capacity",
        "/caseloads/sarah-thompson",
        "/analytics",
        "/patients-requiring-attention",
      ],
    },
    { group: "Clinical", hrefs: ["/patients", "/schedule", "/telehealth"] },
  ],
};

export type HubTab = {
  href: string;
  label: string;
  /** Pages sharing this name are one link in the menu, and tabs of each other on the page. */
  within?: string;
};

/**
 * The sections of the admin menu that hold more than one page, by the address the menu lists. Each
 * page keeps its own address and permission; the tabs a person sees are the pages they may open.
 */
export const hubs: Record<string, readonly HubTab[]> = {
  "/care/intake": [
    { href: "/care/intake", label: "Intake" },
    { href: "/care/intake/matching", label: "Matching" },
  ],
  "/care/operations": [
    { href: "/care/operations", label: "Needs you" },
    { href: "/care/operations/changes", label: "Change requests" },
    { href: "/care/operations/missed", label: "Cancelled and missed" },
    { href: "/care/operations/close-off", label: "Close off" },
    { href: "/care/patient-requests", label: "Patient requests" },
    { href: "/care/operations/app-requests", label: "Detail changes" },
    { href: "/care/coordination", label: "Tasks" },
    { href: "/care/operations/failed-texts", label: "Failed texts" },
  ],
  "/care/oversight": [
    { href: "/care/oversight", label: "Oversight" },
    { href: "/care/records", label: "Records" },
    { href: "/care/sessions", label: "Sessions" },
    { href: "/care/documentation", label: "Clinical notes" },
    { href: "/telehealth/recordings", label: "Recordings" },
  ],
  "/care/schedule": [
    { href: "/care/schedule", label: "Calendar" },
    { href: "/care/schedule/resources", label: "Rooms and leave" },
    { href: "/care/schedule/reminders", label: "Reminders" },
    { href: "/care/schedule/exceptions", label: "Clashes and history" },
  ],
  "/care/therapists": [
    { href: "/care/therapists", label: "Team" },
    { href: "/care/hr", label: "Leave, hours and checks" },
    { href: "/care/hr/timesheets", label: "Timesheets" },
    { href: "/care/hr/pay", label: "Pay rates" },
  ],
  "/care/funding": [
    { href: "/care/funding", label: "Plans and agreements" },
    { href: "/care/billing", label: "Billing and payments" },
  ],
  "/care/reports": [
    { href: "/care/reports", label: "Overview" },
    { href: "/care/reports/system/types", label: "Appointment types" },
    { href: "/care/reports/system/therapy", label: "Therapy services" },
    { href: "/care/reports/system/patients", label: "Patients" },
    { href: "/care/reports/system/therapists", label: "Therapists" },
    { href: "/care/reports/system/visits", label: "Visits" },
    { href: "/care/system-stats", label: "System stats" },
    { href: "/care/system-audit", label: "Compare dates" },
    { href: "/care/audits", label: "Live check", within: "Checks and templates" },
    { href: "/care/daily-audit", label: "Daily audit", within: "Checks and templates" },
    { href: "/care/reports/sample", label: "Blank report", within: "Checks and templates" },
  ],
  "/care/users": [
    { href: "/care/users", label: "Users and roles" },
    { href: "/care/policies", label: "Policies" },
    { href: "/care/referrals/messages", label: "Message templates" },
    { href: "/care/referrals/automation", label: "Intake rules" },
    { href: "/care/ai-oversight", label: "AI oversight" },
    { href: "/care/ai-agent", label: "Work agent" },
  ],
};

/** The section a page belongs to: the closest tab wins, so a record lights the list it came from. */
export function hubOf(pathname: string): string | null {
  let best: { hub: string; length: number } | null = null;
  for (const [hub, tabs] of Object.entries(hubs))
    for (const { href } of tabs)
      if (under(pathname, href) && href.length > (best?.length ?? 0))
        best = { hub, length: href.length };
  return best?.hub ?? null;
}

/** The section's tabs this person may open. */
export const hubTabs = (hub: string, access?: PageAccess | null) =>
  (hubs[hub] ?? []).filter((t) => canOpenPage(t.href, access));

/** Sections whose pages are links under their menu entry instead of tabs across the page. */
const linkedHubs = new Set(["/care/reports"]);

export type SubLink = { href: string; label: string; tabs: HubTab[] };

/** The links under a menu entry that this person may open; empty for a section that uses tabs. */
export function subLinks(hub: string | null, access?: PageAccess | null): SubLink[] {
  if (!hub || !linkedHubs.has(hub)) return [];
  const links: SubLink[] = [];
  for (const tab of hubTabs(hub, access)) {
    const label = tab.within ?? tab.label;
    const same = links.find((l) => l.label === label);
    if (same) same.tabs.push(tab);
    else links.push({ href: tab.href, label, tabs: [tab] });
  }
  return links;
}

/** The link a page belongs to: the closest address wins, as with sections. */
export function subLinkOf(pathname: string, links: readonly SubLink[]): SubLink | undefined {
  let best: { link: SubLink; length: number } | undefined;
  for (const link of links)
    for (const { href } of link.tabs)
      if (under(pathname, href) && href.length > (best?.length ?? 0))
        best = { link, length: href.length };
  return best?.link;
}

/** What is waiting behind a menu entry: its own count, or everything behind its section's tabs. */
export function alertsFor(alerts: Record<string, number>, href: string) {
  const hub = hubOf(href);
  if (!hub || !href.startsWith("/care")) return alerts[href] ?? 0;
  return (hubs[hub] ?? []).reduce((n, t) => n + (alerts[t.href] ?? 0), 0);
}

/**
 * The sidebar for one role, with that person's main work first and split into sections. When a
 * signed-in admin's permissions are known, pages they cannot open are left out of the menu.
 */
export function navigationFor(
  role: Role,
  access?: PageAccess | null,
  { liveOnly = false }: { liveOnly?: boolean } = {},
) {
  const layout = roleLayouts[role];
  const items = navigation.flatMap((g) => g.items);
  const sections: {
    group: string;
    items: NavItem[];
    live: boolean;
    more?: boolean;
    bottom?: boolean;
  }[] = layout
    ? layout.map(({ group, hrefs, live, more, bottom }) => ({
        group,
        live: Boolean(live),
        more: Boolean(more),
        bottom: Boolean(bottom),
        items: hrefs
          .map((entry) => {
            const href = typeof entry === "string" ? entry : entry.href;
            const item = items.find((i) => i.href === href);
            return item && typeof entry !== "string"
              ? { ...item, label: entry.label, icon: entry.icon ?? item.icon }
              : item;
          })
          .filter((i): i is NavItem => i !== undefined),
      }))
    : navigation
        .map(({ group, items: list }) => ({
          group,
          live: group === "Live care",
          items: list.filter((i) => i.roles.includes(role)),
        }))
        .sort((a, b) => Number(b.live) - Number(a.live));
  const scoped = role === "Admin" ? access : null;
  // A page that became a tab of another drops out of the menu when that page opens for this
  // person; someone whose role opens only the old page keeps it.
  const mergedAway = (href: string) =>
    role === "Admin" && Boolean(mergedInto[href]) && canOpenPage(mergedInto[href]!, scoped);
  return (
    sections
      // Signed-in people see the live product only; the sample screens stay for presenting.
      .filter((g) => !liveOnly || g.live)
      .map((g) => ({
        ...g,
        items: g.items.flatMap((i) => {
          if (role === "Admin" && hubs[i.href]) {
            // The entry opens the first of the section's pages this person may see.
            const first = hubTabs(i.href, scoped)[0];
            return first ? [{ ...i, href: first.href }] : [];
          }
          return canOpenPage(i.href, scoped) && !mergedAway(i.href) ? [i] : [];
        }),
      }))
      .filter((g) => g.items.length > 0)
  );
}

/**
 * Every admin page a person may open, one group per section, for places with no tabs across the
 * top: the staff phone app and the menu preview in Users and roles.
 */
export function adminPagesFor(access?: PageAccess | null) {
  const everyday: NavItem[] = [];
  const groups: { group: string; items: NavItem[] }[] = [{ group: "Everyday", items: everyday }];
  for (const item of navigationFor("Admin", access, { liveOnly: true }).flatMap((g) => g.items)) {
    const hub = hubOf(item.href);
    if (!hub) everyday.push(item);
    else
      groups.push({
        group: item.label,
        items: hubTabs(hub, access).map((t) => ({ ...item, href: t.href, label: t.label })),
      });
  }
  return groups.filter((g) => g.items.length > 0);
}

/** Admin pages that now live as a tab of another page, and the page they live in. */
export const mergedInto: Record<string, string> = {
  "/care/assessments": "/care/records",
  "/care/plans": "/care/records",
  "/care/progress": "/care/records",
  "/care/hr/leave": "/care/hr",
  "/therapist/assessments": "/therapist/records",
  "/therapist/plans": "/therapist/records",
};

/** Who the demo is signed in as in each role view. */
export const roleUsers: Record<Role, { name: string; initials: string; title: string }> = {
  Leadership: { name: "Neil Hensley", initials: "NH", title: "Director" },
  Admin: { name: "Jo Marsh", initials: "JM", title: "Administration" },
  Supervisor: { name: "Grace Liu", initials: "GL", title: "Senior OT & Clinical Supervisor" },
  Clinician: { name: "Sarah Thompson", initials: "ST", title: "Occupational Therapist" },
};

type RouteMeta = { section: string; page: string; role: Role };

const routes: { prefix: string; meta: RouteMeta }[] = [
  {
    prefix: "/telehealth/room",
    meta: { section: "My new patients", page: "Video visit", role: "Clinician" },
  },
  {
    prefix: "/telehealth/recordings",
    meta: { section: "Sessions and notes", page: "Telehealth recordings", role: "Clinician" },
  },
  {
    prefix: "/care/funding/agreements/",
    meta: { section: "Plans and agreements", page: "Service agreement", role: "Admin" },
  },
  {
    prefix: "/care/funding/",
    meta: { section: "Plans and agreements", page: "Patient funding", role: "Admin" },
  },
  {
    prefix: "/care/funding",
    meta: { section: "Live care", page: "Plans and agreements", role: "Admin" },
  },
  {
    prefix: "/care/billing/",
    meta: { section: "Billing", page: "Invoice", role: "Admin" },
  },
  {
    prefix: "/care/billing",
    meta: { section: "Live care", page: "Billing and payments", role: "Admin" },
  },
  {
    prefix: "/care/reports/sample",
    meta: { section: "Reports and analytics", page: "Sample report", role: "Admin" },
  },
  {
    prefix: "/care/reports/system",
    meta: { section: "Reports and analytics", page: "System reports", role: "Admin" },
  },
  {
    prefix: "/care/reports",
    meta: { section: "Live care", page: "Reports and analytics", role: "Admin" },
  },
  {
    prefix: "/care/ai-agent",
    meta: { section: "Live care", page: "Work agent", role: "Admin" },
  },
  {
    prefix: "/care/hr/timesheets",
    meta: { section: "People and HR", page: "Timesheets", role: "Admin" },
  },
  {
    prefix: "/care/hr/pay",
    meta: { section: "People and HR", page: "Pay rates", role: "Admin" },
  },
  {
    prefix: "/care/hr",
    meta: { section: "Live care", page: "People and HR", role: "Admin" },
  },
  {
    prefix: "/care/users",
    meta: { section: "Administration", page: "Users and roles", role: "Admin" },
  },
  {
    prefix: "/care/audits",
    meta: { section: "Operations and audits", page: "Live check", role: "Admin" },
  },
  {
    prefix: "/care/daily-audit/areas",
    meta: { section: "Operations and audits", page: "Areas checked", role: "Admin" },
  },
  {
    prefix: "/care/daily-audit/actions",
    meta: { section: "Operations and audits", page: "To-do list", role: "Admin" },
  },
  {
    prefix: "/care/daily-audit/history",
    meta: { section: "Operations and audits", page: "Report history", role: "Admin" },
  },
  {
    prefix: "/care/system-stats",
    meta: { section: "Operations and audits", page: "System stats", role: "Admin" },
  },
  {
    prefix: "/care/system-audit",
    meta: { section: "Operations and audits", page: "Compare dates", role: "Admin" },
  },
  {
    prefix: "/care/daily-audit/settings",
    meta: { section: "Operations and audits", page: "Report settings", role: "Admin" },
  },
  {
    prefix: "/care/daily-audit",
    meta: { section: "Operations and audits", page: "Daily report", role: "Admin" },
  },
  {
    prefix: "/care/policies",
    meta: { section: "Settings", page: "Policies", role: "Admin" },
  },
  {
    prefix: "/care/intake/matching",
    meta: { section: "Live care", page: "Matching", role: "Admin" },
  },
  {
    prefix: "/care/intake",
    meta: { section: "Live care", page: "Intake", role: "Admin" },
  },
  {
    prefix: "/care/referrals/automation",
    meta: { section: "Scheduling", page: "Intake rules", role: "Admin" },
  },
  {
    prefix: "/care/ai-oversight",
    meta: { section: "Live care", page: "AI oversight", role: "Admin" },
  },
  {
    prefix: "/care/coordination/",
    meta: { section: "Tasks", page: "Task", role: "Admin" },
  },
  {
    prefix: "/care/coordination",
    meta: { section: "Live care", page: "Tasks", role: "Admin" },
  },
  {
    prefix: "/therapist/coordination/",
    meta: { section: "Tasks", page: "Task", role: "Clinician" },
  },
  {
    prefix: "/therapist/coordination",
    meta: { section: "My work", page: "Tasks", role: "Clinician" },
  },
  {
    prefix: "/care/progress/reports/",
    meta: { section: "Progress and reports", page: "Clinical report", role: "Admin" },
  },
  {
    prefix: "/care/progress/",
    meta: { section: "Progress and reports", page: "Course of care progress", role: "Admin" },
  },
  {
    prefix: "/care/progress",
    meta: { section: "Live care", page: "Progress and reports", role: "Admin" },
  },
  {
    prefix: "/therapist/progress/reports/",
    meta: { section: "Progress and reports", page: "Clinical report", role: "Clinician" },
  },
  {
    prefix: "/therapist/progress/",
    meta: { section: "Progress and reports", page: "Course of care progress", role: "Clinician" },
  },
  {
    prefix: "/therapist/progress",
    meta: { section: "Live care", page: "Progress and reports", role: "Clinician" },
  },
  {
    prefix: "/therapist/ai",
    meta: { section: "Live care", page: "AI assistants", role: "Clinician" },
  },
  {
    prefix: "/care/documentation/",
    meta: { section: "Sessions and notes", page: "Clinical note", role: "Admin" },
  },
  {
    prefix: "/care/documentation",
    meta: { section: "Sessions and notes", page: "Clinical notes", role: "Admin" },
  },
  {
    prefix: "/therapist/documentation/",
    meta: { section: "My documentation", page: "Clinical note", role: "Clinician" },
  },
  {
    prefix: "/therapist/documentation",
    meta: { section: "My work", page: "Notes", role: "Clinician" },
  },
  {
    prefix: "/care/sessions/",
    meta: { section: "Sessions and notes", page: "Session", role: "Admin" },
  },
  {
    prefix: "/care/sessions",
    meta: { section: "Sessions and notes", page: "Sessions", role: "Admin" },
  },
  {
    prefix: "/therapist/sessions/",
    meta: { section: "My sessions", page: "Session", role: "Clinician" },
  },
  {
    prefix: "/therapist/sessions",
    meta: { section: "Live care", page: "My sessions", role: "Clinician" },
  },
  {
    prefix: "/care/plans/",
    meta: { section: "Treatment plans", page: "Treatment plan", role: "Admin" },
  },
  {
    prefix: "/care/plans",
    meta: { section: "Live care", page: "Treatment plans", role: "Admin" },
  },
  {
    prefix: "/therapist/plans/",
    meta: { section: "Treatment plans", page: "Treatment plan", role: "Clinician" },
  },
  {
    prefix: "/therapist/plans",
    meta: { section: "Live care", page: "Treatment plans", role: "Clinician" },
  },
  {
    prefix: "/care/assessments/",
    meta: { section: "Assessments", page: "Assessment", role: "Admin" },
  },
  {
    prefix: "/care/assessments",
    meta: { section: "Live care", page: "Assessments", role: "Admin" },
  },
  {
    prefix: "/care/records/",
    meta: { section: "Clinical", page: "Record", role: "Admin" },
  },
  {
    prefix: "/care/records",
    meta: { section: "Live care", page: "Clinical records", role: "Admin" },
  },
  {
    prefix: "/therapist/records/",
    meta: { section: "Clinical work", page: "Record", role: "Clinician" },
  },
  {
    prefix: "/therapist/records",
    meta: { section: "Live care", page: "Clinical", role: "Clinician" },
  },
  {
    prefix: "/care/operations/tasks/",
    meta: { section: "Work and approvals", page: "Task", role: "Admin" },
  },
  {
    prefix: "/care/operations/rules/",
    meta: { section: "Work and approvals", page: "Workflow rule", role: "Admin" },
  },
  {
    prefix: "/care/operations",
    meta: { section: "Live care", page: "Work and approvals", role: "Admin" },
  },
  {
    prefix: "/therapist/reports",
    meta: { section: "Live care", page: "My reports", role: "Clinician" },
  },
  {
    prefix: "/therapist/workspace",
    meta: { section: "Live care", page: "My workspace", role: "Clinician" },
  },
  {
    prefix: "/therapist/tasks",
    meta: { section: "Live care", page: "My tasks", role: "Clinician" },
  },
  {
    prefix: "/therapist/assessments/",
    meta: { section: "Assessments", page: "Assessment", role: "Clinician" },
  },
  {
    prefix: "/therapist/assessments",
    meta: { section: "Live care", page: "Assessments", role: "Clinician" },
  },
  {
    prefix: "/therapist/patients/",
    meta: { section: "Patients", page: "Patient", role: "Clinician" },
  },
  {
    prefix: "/therapist/patients",
    meta: { section: "My work", page: "Patients", role: "Clinician" },
  },
  {
    prefix: "/therapist/schedule/telehealth",
    meta: { section: "Schedule", page: "Telehealth", role: "Clinician" },
  },
  {
    prefix: "/therapist/schedule",
    meta: { section: "Live care", page: "My schedule", role: "Clinician" },
  },
  {
    prefix: "/care/schedule/resources",
    meta: { section: "Scheduling", page: "Rooms and leave", role: "Admin" },
  },
  {
    prefix: "/care/schedule/reminders",
    meta: { section: "Scheduling", page: "Reminders", role: "Admin" },
  },
  {
    prefix: "/care/schedule/exceptions",
    meta: { section: "Scheduling", page: "Clashes and history", role: "Admin" },
  },
  {
    prefix: "/care/schedule",
    meta: { section: "Scheduling", page: "Calendar", role: "Admin" },
  },
  {
    prefix: "/care/therapists",
    meta: { section: "Therapists", page: "Therapists", role: "Admin" },
  },
  { prefix: "/assistant", meta: { section: "AI", page: "Ask Medisense AI", role: "Admin" } },
  { prefix: "/profile", meta: { section: "Live care", page: "My profile", role: "Clinician" } },
  {
    prefix: "/care/new",
    meta: { section: "Live care", page: "Intake", role: "Admin" },
  },
  {
    prefix: "/care/referrals/",
    meta: { section: "Patients", page: "Referral", role: "Admin" },
  },
  {
    prefix: "/care/referrals",
    meta: { section: "Live care", page: "Intake", role: "Admin" },
  },
  {
    prefix: "/care/oversight",
    meta: { section: "Live care", page: "Clinical", role: "Admin" },
  },
  {
    prefix: "/care/patient-requests",
    meta: { section: "Scheduling", page: "Patient requests", role: "Admin" },
  },
  { prefix: "/care/messages", meta: { section: "Live care", page: "Messages", role: "Admin" } },
  { prefix: "/care/", meta: { section: "Patients", page: "Patient", role: "Admin" } },
  { prefix: "/care", meta: { section: "Live care", page: "Patients", role: "Admin" } },
  { prefix: "/therapist/home", meta: { section: "My work", page: "Today", role: "Clinician" } },
  {
    prefix: "/therapist",
    meta: { section: "Live care", page: "My new patients", role: "Clinician" },
  },
  { prefix: "/messages", meta: { section: "Live care", page: "Messages", role: "Clinician" } },
  { prefix: "/sessions", meta: { section: "AI notes", page: "Oliver Grant", role: "Clinician" } },
  { prefix: "/admin-queue", meta: { section: "Admin", page: "Work queue", role: "Admin" } },
  {
    prefix: "/before-after",
    meta: { section: "Organisation", page: "Before and after", role: "Leadership" },
  },
  {
    prefix: "/since-yesterday",
    meta: { section: "Organisation", page: "Since yesterday", role: "Leadership" },
  },
  { prefix: "/telehealth", meta: { section: "Clinical", page: "Telehealth", role: "Clinician" } },
  { prefix: "/billing", meta: { section: "Business", page: "Billing and claims", role: "Admin" } },
  {
    prefix: "/hospital",
    meta: { section: "Business", page: "Hospital operations", role: "Leadership" },
  },
  { prefix: "/erp", meta: { section: "Business", page: "ERP", role: "Leadership" } },
  { prefix: "/roadmap", meta: { section: "Platform", page: "Roadmap", role: "Leadership" } },
  {
    prefix: "/intake",
    meta: { section: "Intake & Admin", page: "AI referrals", role: "Admin" },
  },
  { prefix: "/forms", meta: { section: "Intake & Admin", page: "AI forms", role: "Admin" } },
  { prefix: "/tasks", meta: { section: "Intake & Admin", page: "Tasks", role: "Admin" } },
  {
    prefix: "/admin-operations",
    meta: { section: "Intake & Admin", page: "Admin Operations", role: "Admin" },
  },
  {
    prefix: "/automations",
    meta: { section: "Intake & Admin", page: "Automations", role: "Leadership" },
  },
  { prefix: "/schedule", meta: { section: "Clinical", page: "Schedule", role: "Admin" } },
  { prefix: "/reports", meta: { section: "AI workspace", page: "AI reports", role: "Clinician" } },
  {
    prefix: "/analytics",
    meta: { section: "Organisation", page: "AI insights", role: "Leadership" },
  },
  { prefix: "/portal", meta: { section: "Platform", page: "Family Portal", role: "Leadership" } },
  {
    prefix: "/settings",
    meta: { section: "Platform", page: "Security & Integrations", role: "Leadership" },
  },
  {
    prefix: "/team-capacity",
    meta: { section: "Organisation", page: "Team capacity", role: "Leadership" },
  },
  {
    prefix: "/patients-requiring-attention",
    meta: { section: "Organisation", page: "Patients to review", role: "Leadership" },
  },
  {
    prefix: "/caseloads",
    meta: { section: "Clinical · Caseloads", page: "Sarah Thompson", role: "Leadership" },
  },
  {
    prefix: "/supervision",
    meta: { section: "AI briefs", page: "Sarah Thompson", role: "Supervisor" },
  },
  { prefix: "/my-day", meta: { section: "My work", page: "My day", role: "Clinician" } },
  {
    prefix: "/case-notes",
    meta: { section: "AI workspace", page: "AI notes", role: "Clinician" },
  },
  {
    prefix: "/progress-reports",
    meta: { section: "AI Workspace · Progress Reports", page: "Emily Carter", role: "Clinician" },
  },
  {
    prefix: "/admin-insights",
    meta: { section: "AI Workspace", page: "Admin Insights", role: "Leadership" },
  },
  // Last, so "/clients-requiring-attention" matches its own entry first.
  {
    prefix: "/patients/",
    meta: { section: "Clinical · Patients", page: "Patient profile", role: "Clinician" },
  },
  { prefix: "/patients", meta: { section: "Clinical", page: "Patients", role: "Leadership" } },
];

const overview: RouteMeta = { section: "Organisation", page: "Dashboard", role: "Leadership" };

export function routeMeta(pathname: string): RouteMeta {
  return routes.find((r) => pathname.startsWith(r.prefix))?.meta ?? overview;
}

/** Screens that stand alone, without the staff sidebar and top bar. */
export { isStandalone } from "./standalone";

/** Detail pages that belong to a differently named sidebar entry. */
const activeAliases: Record<string, string[]> = { "/reports": ["/progress-reports"] };

const under = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  // Every page of an admin section lights its one entry.
  const hub = hubOf(href);
  if (hub) return hubOf(pathname) === hub;
  if (href.startsWith("/care") && hubOf(pathname)) return false;
  // A page inside a tab lights up the page that holds it.
  if (Object.entries(mergedInto).some(([from, to]) => to === href && under(pathname, from))) {
    return true;
  }
  const hrefs = navigation.flatMap((g) => g.items.map((i) => i.href));
  const section = href.split("/").slice(0, 2).join("/");
  // Single-record entries (e.g. /sessions/oliver-grant) light up for their whole section, unless
  // another entry shares that section; then each entry matches its own address only.
  const shared = hrefs.some((h) => h !== href && h.split("/").slice(0, 2).join("/") === section);
  const own = shared ? href : section;
  const inSection = [own, ...(shared ? [] : (activeAliases[section] ?? []))].some((p) =>
    under(pathname, p),
  );
  if (!inSection) return false;
  // A more specific entry wins, so "/care/therapists" doesn't also light up "/care".
  return !hrefs.some((h) => h !== href && h.startsWith(`${href}/`) && under(pathname, h));
}

export const roleHome: Record<Role, string> = {
  Leadership: "/admin/home",
  Admin: "/admin-queue",
  Supervisor: "/supervision/sarah-thompson",
  Clinician: "/my-day",
};
