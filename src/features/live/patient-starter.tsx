"use client";

import { KeyRound, LogOut } from "lucide-react";
import { useState } from "react";
import { MedisenseMark } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { confirmSignOut } from "@/components/shell/sign-out-confirm";
import { useLiveEvents } from "@/lib/live/client";
import type { SessionUser } from "@/lib/live/types";
import {
  MyRequests,
  RequestButtons,
  requestFormUrl,
  useCareRequests,
  type OpenRequest,
} from "./care-requests";
import { PasswordForm } from "./patient-panels";
import { useReferralMessages } from "./app-referral";

/** The request form in a large sheet on the website. */
export function RequestSheet({
  ask,
  onClose,
  onSent,
}: {
  ask: OpenRequest;
  onClose: () => void;
  onSent: () => void;
}) {
  useReferralMessages(onClose, (sent) => {
    toast(`Request ${sent.reference} sent`, { tone: "success" });
    onSent();
  });
  return (
    <Sheet
      title={ask.kind === "self" ? "Request therapy" : "Add a family member"}
      description={
        ask.from
          ? "Your earlier answers are filled in. Change what you need to."
          : "What we already know is filled in."
      }
      onClose={onClose}
      size="lg"
      fluid
    >
      <iframe
        title="Request form"
        src={requestFormUrl(ask)}
        className="h-[70vh] w-full rounded-card border border-border bg-surface"
      />
    </Sheet>
  );
}

/**
 * Home for someone with an account who isn't a patient, and manages nobody yet. Visits, documents
 * and the rest appear as soon as a request is accepted.
 */
export function PatientStarter({
  user,
  onAccepted,
}: {
  user: SessionUser;
  /** Something changed that may have made them, or someone they added, a patient. */
  onAccepted: () => void;
}) {
  const requests = useCareRequests();
  const [ask, setAsk] = useState<OpenRequest | null>(null);
  const [password, setPassword] = useState(false);
  useLiveEvents((e) => {
    if (e.type === "care" || e.type === "notification") onAccepted();
  }, true);
  return (
    <div className="min-h-dvh bg-page">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-240 items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <span className="flex items-center gap-3">
            <MedisenseMark className="h-9 w-10" />
            <span className="text-section font-semibold text-ink-900">Medisense</span>
          </span>
          <span className="flex items-center gap-1">
            <Button variant="ghost" onClick={() => setPassword(true)}>
              <KeyRound className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Change password</span>
              <span className="sr-only sm:hidden">Change password</span>
            </Button>
            <Button
              variant="ghost"
              onClick={() => confirmSignOut(() => window.location.replace("/login"))}
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
              <span className="sr-only sm:hidden">Sign out</span>
            </Button>
          </span>
        </div>
      </header>
      <main className="mx-auto flex max-w-240 flex-col gap-8 px-4 pt-8 pb-16 sm:px-8">
        <div>
          <h1 className="type-display text-h1 text-ink-900">Welcome, {user.name.split(" ")[0]}</h1>
          <p className="mt-1.5 text-body text-ink-700">
            Tell us who needs therapy. When we accept a request, visits, documents and messages open
            here.
          </p>
        </div>
        <RequestButtons data={requests.data} onOpen={setAsk} />
        <section aria-labelledby="my-requests">
          <h2 id="my-requests" className="mb-3 text-section font-semibold text-ink-900">
            My requests
          </h2>
          <MyRequests requests={requests} onOpen={setAsk} />
        </section>
      </main>
      {ask && (
        <RequestSheet
          ask={ask}
          onClose={() => setAsk(null)}
          onSent={() => {
            setAsk(null);
            requests.reload();
          }}
        />
      )}
      {password && (
        <Sheet title="Change your password" onClose={() => setPassword(false)} size="sm">
          <PasswordForm onDone={() => setPassword(false)} />
        </Sheet>
      )}
    </div>
  );
}
