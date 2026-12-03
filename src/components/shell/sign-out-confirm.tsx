"use client";

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { signOut } from "@/lib/live/client";

/*
 * Every "Sign out" asks first. The question lives in one host in the root layout, so it survives
 * the menu or sheet that asked closing underneath it.
 */
type Request = { after: () => void };
const EVENT = "medisense:sign-out";

/** Asks "Sign out?"; on yes, signs out and then runs `after` (usually a reload to /login). */
export function confirmSignOut(after: () => void) {
  window.dispatchEvent(new CustomEvent<Request>(EVENT, { detail: { after } }));
}

export function SignOutConfirmHost() {
  const [request, setRequest] = useState<Request | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onAsk = (event: Event) => setRequest((event as CustomEvent<Request>).detail);
    window.addEventListener(EVENT, onAsk);
    return () => window.removeEventListener(EVENT, onAsk);
  }, []);
  if (!request) return null;
  return (
    <ConfirmDialog
      title="Sign out?"
      confirmLabel={busy ? "Signing out…" : "Sign out"}
      danger
      busy={busy}
      onClose={() => !busy && setRequest(null)}
      onConfirm={() => {
        setBusy(true);
        void signOut().finally(() => {
          setBusy(false);
          setRequest(null);
          request.after();
        });
      }}
    >
      You&apos;ll need to sign in again to get back to your work.
    </ConfirmDialog>
  );
}
