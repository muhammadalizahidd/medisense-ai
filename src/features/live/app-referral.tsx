"use client";

import { Check } from "lucide-react";
import { useEffect, useRef } from "react";
import { AppCard, AppNavBar } from "@/features/mobile/ui";
import { requestFormUrl, type OpenRequest } from "./care-requests";

export type SentReferral = { reference: string };

/** Listens to the embedded form: it was sent, or the person is done with it. */
export function useReferralMessages(onClose: () => void, onSent: (sent: SentReferral) => void) {
  const handlers = useRef({ onClose, onSent });
  useEffect(() => {
    handlers.current = { onClose, onSent };
  });
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string } & Partial<SentReferral>;
      if (data.type === "medisense-referral" && data.reference)
        handlers.current.onSent({ reference: data.reference });
      if (data.type === "medisense-referral-close") handlers.current.onClose();
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
}

/**
 * The referral form inside the patient app. It's the same form as /refer, sized for the phone,
 * so anyone can refer without an account, and patients can ask for another service.
 */
export function ReferralOverlay({
  onClose,
  onSent,
  ask = null,
}: {
  onClose: () => void;
  onSent: (sent: SentReferral | null) => void;
  /** A request from a signed-in account, for themselves or a family member. */
  ask?: OpenRequest | null;
}) {
  // A request from an account shows in that account, so only a visitor needs the thank-you.
  useReferralMessages(onClose, (sent) => onSent(ask ? null : sent));
  const title = !ask
    ? "Make a referral"
    : ask.kind === "self"
      ? "Request therapy"
      : "Add a family member";

  return (
    <div data-app-screen className="absolute inset-0 z-30 flex flex-col bg-page app-safe-top">
      <AppNavBar title={title} onBack={onClose} alwaysTitle />
      <p className="border-b border-border px-4 pb-2 text-center text-small text-ink-500">
        {ask
          ? ask.from
            ? "Your earlier answers are filled in."
            : "What we already know is filled in."
          : "No account needed. Your draft is saved."}
      </p>
      <iframe
        title={title}
        src={ask ? requestFormUrl(ask) : "/refer/app"}
        className="min-h-0 w-full flex-1 border-0"
      />
    </div>
  );
}

/** Shown after a referral is sent from the app without an account: thanks, and what happens next. */
export function SentCard({ sent }: { sent: SentReferral }) {
  return (
    <AppCard>
      <p className="flex items-center gap-2 text-small font-semibold text-healthy">
        <Check className="size-4" aria-hidden="true" /> Referral {sent.reference} sent
      </p>
      <p className="mt-2 text-caption text-ink-700">
        Our team contacts the patient or their family. If we need something else, we&apos;ll phone
        you. Progress isn&apos;t shown online.
      </p>
    </AppCard>
  );
}
