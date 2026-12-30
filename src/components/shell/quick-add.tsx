"use client";

import { CalendarPlus, FileInput, Plus, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { BookVisitPanel } from "@/features/live/quick-book";
import { useSession } from "@/lib/live/client";
import { NewReferralSheet } from "@/features/intake/new-referral";
import { BookVisitSheet } from "@/features/schedule/book-visit";

const actions = [
  {
    id: "client",
    label: "Add patient",
    detail: "Their record, portal and therapist",
    icon: UserPlus,
  },
  {
    id: "referral",
    label: "New referral",
    detail: "Paste an email, fax or letter",
    icon: FileInput,
  },
  { id: "visit", label: "Book visit", detail: "Home visit or telehealth", icon: CalendarPlus },
] as const;

/** The way to create something from any screen, for every workspace. */
export function QuickAdd() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<(typeof actions)[number]["id"] | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { user } = useSession();
  const live = user?.role === "admin";
  // Adding a patient approves them, so it is offered only to staff who work intake.
  // Therapists and other signed-in roles would only be sent back from the staff form.
  const canAddPatient = !user || (live && user.permissions.includes("referrals.process"));
  const shown = actions.filter(
    (a) => a.id === "visit" || canAddPatient || (a.id === "referral" && !live),
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onClick = (event: MouseEvent) => {
      if (!panel.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div ref={panel} className="relative">
      <Button size="sm" className="mr-1 h-9" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">New</span>
      </Button>
      {open && (
        <div className="absolute top-11 right-0 z-30 w-72 max-w-[calc(100vw-2rem)] rounded-card border border-border bg-raised p-1.5 shadow-overlay">
          {shown.map(({ id, label, icon: Icon, ...action }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setOpen(false);
                if (id === "client") router.push("/care/intake?who=new");
                else if (id === "referral" && live) router.push("/care/intake?add=email");
                else setSheet(id);
              }}
              className="flex w-full cursor-pointer items-center gap-3 rounded-control px-2.5 py-2 text-left hover:bg-canvas"
            >
              <span className="flex size-9 flex-none items-center justify-center rounded-full bg-accent-tint text-accent">
                <Icon className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-small font-semibold">{label}</span>
                <span className="block truncate text-caption text-ink-500">{action.detail}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {sheet === "referral" && !live && (
        <NewReferralSheet onClose={() => setSheet(null)} onAdded={() => router.push("/intake")} />
      )}
      {sheet === "visit" &&
        (live ? (
          <Sheet
            title="Book a visit"
            description="For someone who is already a patient."
            onClose={() => setSheet(null)}
            size="lg"
            fluid
          >
            <BookVisitPanel />
          </Sheet>
        ) : (
          <BookVisitSheet
            onClose={() => setSheet(null)}
            onBooked={() => router.push("/schedule")}
          />
        ))}
    </div>
  );
}
