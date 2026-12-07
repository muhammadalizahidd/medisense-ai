"use client";

import { CalendarPlus, FileInput, Plus, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { BookVisitPanel } from "@/features/live/quick-book";
import { AiReferralSheet } from "@/features/live/ai-referral";
import { useAiEnabled } from "@/components/ai/ai-switch";
import { useSession } from "@/lib/live/client";
import { NewReferralSheet } from "@/features/intake/new-referral";
import { BookVisitSheet } from "@/features/schedule/book-visit";

const actions = [
  {
    id: "client",
    label: "Add patient",
    detail: "Add a patient and book their first visit",
    icon: UserPlus,
  },
  {
    id: "referral",
    label: "New referral",
    detail: "AI reads it for you to check",
    plainDetail: "Enter it and check the details",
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
  const ai = useAiEnabled();
  // Adding a patient books their first visit, so it's offered only to staff who can book.
  // Therapists and other signed-in roles would only be sent back from the staff form.
  const canAddPatient = !user || (live && user.permissions.includes("schedule.manage"));
  const shown = actions.filter((a) => a.id !== "client" || canAddPatient);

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
                // Without the reader, a live referral goes straight to the form.
                if ((id === "client" && !live) || (id === "referral" && live && !ai)) {
                  router.push(id === "referral" ? "/care?add=referral" : "/care?add=patient");
                } else setSheet(id);
              }}
              className="flex w-full cursor-pointer items-center gap-3 rounded-control px-2.5 py-2 text-left hover:bg-canvas"
            >
              <span className="flex size-9 flex-none items-center justify-center rounded-full bg-accent-tint text-accent">
                <Icon className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-small font-semibold">{label}</span>
                <span className="block truncate text-caption text-ink-500">
                  {!ai && "plainDetail" in action ? action.plainDetail : action.detail}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
      {sheet === "referral" &&
        (live ? (
          ai && <AiReferralSheet onClose={() => setSheet(null)} />
        ) : (
          <NewReferralSheet onClose={() => setSheet(null)} onAdded={() => router.push("/intake")} />
        ))}
      {sheet === "client" && live && (
        <Sheet
          title="Add a patient"
          description="The basics and their first visit. Switch on any other details you have; the rest is left for intake."
          onClose={() => setSheet(null)}
          size="lg"
          fluid
        >
          <BookVisitPanel mode="add" />
        </Sheet>
      )}
      {sheet === "visit" &&
        (live ? (
          <Sheet
            title="Book a visit"
            description="Find the patient or add someone new. Only the basics are needed now; intake can finish the rest."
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
