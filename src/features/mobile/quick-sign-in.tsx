"use client";

import { ChevronDown, ChevronRight, Loader2, Zap } from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/ui/premium";
import { api, sessionChanged } from "@/lib/live/client";
import type { DemoAccount } from "@/lib/live/types";
import { AppListCard, AppRow, AppSheet } from "./phone-frame";

/** The small button under a sign-in form. One account signs in at once; more open a list. */
export function QuickSignInButton({
  accounts,
  busy,
  onPick,
  onOpen,
}: {
  accounts: { name: string }[];
  busy?: boolean;
  onPick: () => void;
  onOpen?: () => void;
}) {
  const only = accounts.length === 1 ? accounts[0] : null;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={only ? onPick : onOpen}
      aria-haspopup={only ? undefined : "dialog"}
      className="mx-auto flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border-strong bg-surface px-5 text-small font-semibold text-ink-700 hover:text-accent active:scale-[0.98] disabled:cursor-default"
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      ) : (
        <Zap className="size-4 text-accent" aria-hidden="true" />
      )}
      {only ? `Sign in as ${only.name}` : "Quick sign-in"}
      {!only && <ChevronDown className="size-4" aria-hidden="true" />}
    </button>
  );
}

/**
 * One-tap demo sign-in inside a mobile app, listing only that app's own kind of account. The
 * session is shared by every app and the website in this browser.
 */
export function QuickSignIn({
  accounts,
  onSignedIn,
}: {
  accounts: DemoAccount[];
  onSignedIn: () => void;
}) {
  // The device the sheet is drawn on; set while the sheet is open.
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const first = accounts[0];
  if (!first) return null;

  async function signIn(id: string) {
    setBusy(id);
    setError(null);
    try {
      await api("/api/auth/demo", { body: { email: id } });
      onSignedIn();
      sessionChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't sign in. Try again.");
      setBusy(null);
    }
  }

  const message = error && (
    <p role="alert" className="mt-2 mb-3 text-center text-small font-medium text-over">
      {error}
    </p>
  );

  return (
    <div ref={anchor} className="mt-1 mb-3 flex flex-col">
      <QuickSignInButton
        accounts={accounts}
        busy={busy !== null}
        onPick={() => void signIn(first.id)}
        onOpen={() => {
          const el = anchor.current;
          if (el) setHost(el.closest<HTMLElement>("[data-app]") ?? el);
        }}
      />
      {!host && message}
      {host &&
        // Drawn on the device itself, above everything on the screen: inside the link it was
        // clipped by the welcome layout and styled as a link along with it.
        createPortal(
          <div className="absolute inset-0 z-30">
            <AppSheet title="Quick sign-in" onClose={() => setHost(null)}>
              <p className="mb-3 text-small text-ink-700">Demo accounts. Tap one to sign in.</p>
              {message}
              <AppListCard>
                {accounts.map((a) => (
                  <AppRow
                    key={a.id}
                    leading={<Avatar name={a.name} size={44} kind="staff" />}
                    title={a.name}
                    subtitle={a.role}
                    disabled={busy !== null}
                    onClick={() => void signIn(a.id)}
                    trailing={
                      busy === a.id ? (
                        <Loader2
                          className="size-4.5 flex-none animate-spin text-accent motion-reduce:animate-none"
                          aria-label="Signing in"
                        />
                      ) : (
                        <ChevronRight className="size-4.5 flex-none" aria-hidden="true" />
                      )
                    }
                  />
                ))}
              </AppListCard>
            </AppSheet>
          </div>,
          host,
        )}
    </div>
  );
}
