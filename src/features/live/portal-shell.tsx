"use client";

import {
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  House,
  LogOut,
  MessageCircle,
  Palette,
  ShieldCheck,
  Smartphone,
  Target,
  Undo2,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AiOnly } from "@/components/ai/ai-switch";
import { GuidePanel, useGuide } from "@/components/shell/page-guide";
import { confirmSignOut } from "@/components/shell/sign-out-confirm";
import { ThemeChoices } from "@/components/shell/theme-menu";
import { MedisenseMark } from "@/components/ui/brand";
import { Avatar } from "@/components/ui/premium";
import { Sheet } from "@/components/ui/sheet";
import { AiGlyph } from "@/features/mobile/ai-glyph";
import { cn } from "@/lib/cn";
import type { FamilyPatientDto } from "@/lib/live/family";
import { switchTo } from "./portal-family-web";
import type { Go, View } from "./portal-kit";

/** The four places in the menu, and the pages that belong to each. */
export type Section = { id: View; label: string; icon: LucideIcon; pages: View[] };

export const SECTIONS: Section[] = [
  { id: "home", label: "Home", icon: House, pages: ["home"] },
  { id: "visits", label: "Visits", icon: CalendarDays, pages: ["visits"] },
  { id: "care", label: "Care", icon: Target, pages: ["care", "history", "documents", "requests"] },
  { id: "messages", label: "Messages", icon: MessageCircle, pages: ["messages"] },
];

type Item = Section & { to: View; count: number };

function NavButtons({ items, view, go, phone }: NavProps & { phone?: boolean }) {
  return items.map((n) => {
    const on = n.pages.includes(view);
    return (
      <button
        key={n.id}
        type="button"
        onClick={() => go(n.to)}
        aria-current={on ? "page" : undefined}
        className={cn(
          "relative cursor-pointer font-semibold transition-colors duration-(--duration-fast)",
          phone
            ? cn(
                "flex h-14 flex-col items-center justify-center gap-0.5 text-caption",
                on ? "text-accent" : "text-ink-500",
              )
            : cn(
                "flex h-11 flex-none items-center gap-2 rounded-control px-4 text-small whitespace-nowrap",
                on ? "bg-accent-fill text-on-accent" : "text-ink-700 hover:bg-sunken",
              ),
        )}
      >
        <n.icon className={phone ? "size-5.5" : "size-4.5"} aria-hidden="true" />
        {n.label}
        {n.count > 0 && (
          <span
            className={cn(
              "grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-caption font-semibold",
              on && !phone ? "bg-on-accent text-accent" : "bg-over text-on-accent",
              phone && "absolute top-0.5 left-[calc(50%+0.25rem)]",
            )}
          >
            {n.count}
            <span className="sr-only"> new</span>
          </span>
        )}
      </button>
    );
  });
}

type NavProps = { items: Item[]; view: View; go: Go };

/** The menu on a phone: the same places, along the bottom where a thumb reaches. */
export function PortalTabBar(props: NavProps) {
  return (
    <nav
      aria-label="Portal"
      className="fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col border-t border-border bg-surface px-2 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <NavButtons {...props} phone />
    </nav>
  );
}

const itemClass =
  "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control px-2.5 py-1.5 text-left text-small text-ink-900 hover:bg-sunken hover:no-underline focus-visible:bg-sunken";

/** The person's own menu: whose care is open, their account and the settings nobody needs daily. */
function ProfileMenu({
  me,
  showing,
  patients,
  family,
  go,
  onAsk,
  onLook,
  onGuide,
}: {
  me: { name: string; email: string };
  showing: string;
  patients: FamilyPatientDto[];
  /** Whether this account can add and look after family. */
  family: boolean;
  go: Go;
  onAsk: () => void;
  onLook: () => void;
  onGuide: (() => void) | null;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    list.current?.querySelector<HTMLElement>("[role^=menuitem]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const all = [...(list.current?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [])];
      const at = all.indexOf(document.activeElement as HTMLElement);
      all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
    };
    const away = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", away);
    window.addEventListener("focusin", away);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", away);
      window.removeEventListener("focusin", away);
    };
  }, [open]);

  const pick = (run: () => void) => () => {
    setOpen(false);
    run();
  };
  const item = (Icon: LucideIcon, label: string, run: () => void, className?: string) => (
    <button type="button" role="menuitem" onClick={pick(run)} className={cn(itemClass, className)}>
      <Icon className="size-4.5 flex-none text-ink-500" aria-hidden="true" />
      {label}
    </button>
  );
  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Your menu. Looking at ${showing}`}
        onClick={() => setOpen(!open)}
        className="flex h-11 cursor-pointer items-center gap-2.5 rounded-full border border-border-strong bg-surface pr-3 pl-1 transition-colors hover:border-accent hover:bg-accent-tint"
      >
        <Avatar name={showing} size={34} kind="patient" />
        <span className="hidden max-w-40 truncate text-small font-semibold text-ink-900 sm:block">
          {showing.split(" ")[0]}
        </span>
        <ChevronDown className="size-4 text-ink-500" aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={list}
          role="menu"
          aria-label="Your menu"
          className="absolute top-full right-0 z-40 mt-2 max-h-[calc(100dvh-7rem)] w-72 overflow-y-auto rounded-card border border-border bg-raised p-2 shadow-overlay"
        >
          <div className="px-2.5 pt-1 pb-2">
            <p className="truncate text-small font-semibold text-ink-900">{me.name}</p>
            <p className="truncate text-caption text-ink-500">{me.email}</p>
          </div>
          {(patients.length > 1 || family) && (
            <div className="border-t border-border py-1.5">
              {patients.length > 1 && (
                <div role="group" aria-label="Whose care">
                  <p className="px-2.5 pt-1 pb-1 text-caption text-ink-500">Whose care</p>
                  {patients.map((x) => (
                    <button
                      key={x.clientId}
                      type="button"
                      role="menuitemradio"
                      aria-checked={x.active}
                      onClick={pick(() => {
                        if (!x.active) void switchTo(x.relationship === "Self" ? null : x.clientId);
                      })}
                      className={cn(itemClass, x.active && "bg-accent-tint")}
                    >
                      <Avatar name={x.name} size={32} kind="patient" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{x.name}</span>
                        <span className="block text-caption text-ink-500">
                          {x.relationship === "Self" ? "You" : x.relationship}
                        </span>
                      </span>
                      {x.active && <Check className="size-4 text-accent" aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              )}
              {family && item(Users, "My family", () => go("family"))}
            </div>
          )}
          <div className="border-t border-border py-1.5">
            {item(ShieldCheck, "Account", () => go("account"))}
            {item(Palette, "Appearance", onLook)}
            <Link href="/mobile/patient" role="menuitem" className={itemClass}>
              <Smartphone className="size-4.5 flex-none text-ink-500" aria-hidden="true" />
              Mobile app
            </Link>
            {onGuide && item(CircleHelp, "Guide", onGuide)}
            <AiOnly>
              <button
                type="button"
                role="menuitem"
                onClick={pick(onAsk)}
                className={cn(itemClass, "md:hidden")}
              >
                <AiGlyph size={18} aria-hidden="true" />
                Ask Medisense
              </button>
            </AiOnly>
          </div>
          <div className="border-t border-border pt-1.5">
            {item(LogOut, "Sign out", () =>
              confirmSignOut(() => window.location.replace("/login")),
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** The portal's one bar: logo, the four places, Ask Medisense and the person's menu. */
export function PortalTopBar({
  items,
  view,
  go,
  me,
  who,
  canGoBack,
  patients,
  family,
  brand,
  onAsk,
}: NavProps & {
  me: { name: string; email: string };
  /** Whose record is open, when it isn't the reader's own. */
  who: string | null;
  /** They have a record of their own to go back to. */
  canGoBack: boolean;
  patients: FamilyPatientDto[];
  family: boolean;
  brand: { active: boolean; onChange: (on: boolean) => void };
  onAsk: () => void;
}) {
  const [look, setLook] = useState(false);
  const guide = useGuide();
  return (
    <div className="sticky top-0 z-30">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-15 max-w-340 items-center gap-4 px-4 md:h-(--topnav-h) md:px-6 xl:gap-8 xl:px-8">
          <button
            type="button"
            onClick={() => go("home")}
            aria-label="Medisense patient portal, home"
            className="flex cursor-pointer items-center gap-2.5"
          >
            <MedisenseMark className="h-8" />
            <span className="text-section font-extrabold tracking-tight text-ink-900 md:max-lg:hidden">
              Medisense
            </span>
          </button>
          <nav aria-label="Portal" className="hidden flex-1 items-center gap-1 md:flex xl:gap-1.5">
            <NavButtons items={items} view={view} go={go} />
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <AiOnly>
              <button
                type="button"
                onClick={onAsk}
                title="Ask about your visits, plan and documents"
                className="hidden h-10 cursor-pointer items-center gap-2 rounded-control border border-border-strong px-3.5 text-small font-semibold whitespace-nowrap text-ink-900 transition-colors hover:bg-sunken md:flex"
              >
                <AiGlyph size={16} aria-hidden="true" />
                <span className="max-lg:sr-only">Ask Medisense</span>
              </button>
            </AiOnly>
            <ProfileMenu
              me={me}
              showing={who ?? me.name}
              patients={patients}
              family={family}
              go={go}
              onAsk={onAsk}
              onLook={() => setLook(true)}
              onGuide={guide.guide ? () => guide.setOpen(true) : null}
            />
          </div>
        </div>
      </header>
      {who && (
        // On every page, so nobody acts on the wrong person's care.
        <div className="border-b border-border bg-accent-tint">
          <div className="mx-auto flex min-h-11 max-w-340 items-center gap-3 px-4 text-small text-ink-900 md:px-6 xl:px-8">
            <p className="min-w-0 flex-1 py-2">
              You&apos;re looking at <b>{who}</b>&apos;s care.
            </p>
            {canGoBack && (
              <button
                type="button"
                onClick={() => void switchTo(null, "/patient/home")}
                className="flex h-11 flex-none cursor-pointer items-center gap-1.5 font-semibold text-accent hover:underline"
              >
                <Undo2 className="size-4" aria-hidden="true" />
                Back to mine
              </button>
            )}
          </div>
        </div>
      )}
      {look && (
        <Sheet title="Appearance" onClose={() => setLook(false)} size="sm">
          <ThemeChoices brand={brand} />
        </Sheet>
      )}
      {guide.open && guide.guide && (
        <GuidePanel guide={guide.guide} onClose={() => guide.setOpen(false)} />
      )}
    </div>
  );
}
