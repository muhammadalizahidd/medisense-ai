"use client";

import { KeyRound, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { inputClass } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { LoginDetails } from "@/features/admin-flow/portal-access";
import { api, useResource, useSession } from "@/lib/live/client";
import type { AcceptedLogin } from "@/lib/live/family-rules";
import { shortDate, timeOfDay } from "@/lib/live/time";
import type { PortalAccessDto } from "@/lib/live/types";
import { Panel, Skeleton } from "../bits";

const WAYS = ["Phone call", "Text", "Email", "In person"] as const;
const stamp = (iso: string) => `${shortDate(iso)}, ${timeOfDay(iso)}`;

/** How this patient signs in, and whose family they are part of. */
export function PortalPanel({ clientId, name }: { clientId: string; name: string }) {
  const { user } = useSession();
  const allowed = user?.role === "admin" && user.permissions.includes("patient-requests.process");
  const canAccept = user?.role === "admin" && user.permissions.includes("referrals.process");
  const url = `/api/care/clients/${clientId}/access`;
  const { data, error, reload } = useResource<PortalAccessDto>(allowed ? url : null);
  const [email, setEmail] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [login, setLogin] = useState<AcceptedLogin | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const first = name.split(" ")[0] ?? name;

  if (!allowed) return null;
  if (!data)
    return error ? (
      <Panel title="Patient portal">
        <p role="alert" className="text-small text-over">
          {error}
        </p>
        <Button size="sm" className="mt-3" onClick={reload}>
          Retry
        </Button>
      </Panel>
    ) : (
      <Skeleton className="h-48" />
    );

  const send = async (body: object) => {
    setBusy(true);
    setProblem(null);
    try {
      const done = await api<{ login?: AcceptedLogin }>(url, { method: "POST", body });
      if (done.login) setLogin(done.login);
      else toast("Recorded as passed on");
      setConfirming(false);
      setEmail(null);
      reload();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  };

  const managed = data.status === "managed";
  const status = {
    none: ["watch", "No password yet"],
    issued: ["watch", "Password issued"],
    active: ["healthy", "Signs in"],
    managed: ["neutral", "Managed by family"],
  } as const;
  const [tone, label] = data.closed ? (["over", "Account closed"] as const) : status[data.status];
  const issueLabel = managed
    ? `Give ${first} their own sign-in`
    : data.status === "none"
      ? "Issue a password"
      : "Issue a new password";
  const needsEmail = managed || !data.email;
  const typed = email ?? data.email;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="Patient portal" action={<Tag tone={tone}>{label}</Tag>}>
        <dl className="text-small">
          <Row label="Sign-in email">
            {managed ? "None. The family account is used" : data.email || "Not recorded yet"}
          </Row>
          {!managed && (
            <>
              <Row label="Password issued">
                {data.issued
                  ? `${stamp(data.issued.at)} by ${data.issued.byName}`
                  : data.status === "active"
                    ? "They set their own"
                    : "Not yet"}
              </Row>
              {data.issued && (
                <Row label="Passed on">
                  {data.issued.passedOn ? (
                    `${data.issued.passedOn.how}, ${stamp(data.issued.passedOn.at)} by ${data.issued.passedOn.byName}`
                  ) : data.status === "active" ? (
                    "They have signed in with it"
                  ) : (
                    <span className="font-semibold text-watch">Not yet</span>
                  )}
                </Row>
              )}
              <Row label="Last sign-in">{data.lastSignIn ? stamp(data.lastSignIn) : "Never"}</Row>
            </>
          )}
        </dl>

        {data.status === "issued" && data.issued && !data.issued.passedOn && (
          <div className="mt-4">
            <p className="text-caption font-semibold text-ink-700">
              How did you give {first} the details?
            </p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {WAYS.map((how) => (
                <Button
                  key={how}
                  size="sm"
                  disabled={busy}
                  onClick={() => void send({ type: "passedOn", how })}
                >
                  {how}
                </Button>
              ))}
            </div>
          </div>
        )}

        {!data.closed && !confirming && (
          <Button size="sm" className="mt-4" onClick={() => setConfirming(true)}>
            <KeyRound className="size-4" aria-hidden="true" />
            {issueLabel}
          </Button>
        )}
        {confirming && (
          <div className="mt-4 rounded-card border border-border-strong p-4">
            <p className="text-small text-ink-700">
              {data.status === "none" || managed
                ? "You'll see a temporary password once, to pass on yourself."
                : `${first} is signed out everywhere and their old password stops working. You'll see the new one once.`}
            </p>
            {(needsEmail || email !== null) && (
              <label className="mt-3 block text-caption font-semibold text-ink-700">
                {first}&apos;s own email
                <input
                  type="email"
                  value={typed}
                  onChange={(e) => setEmail(e.target.value)}
                  className={cn(inputClass, "mt-1")}
                />
              </label>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="primary"
                loading={busy}
                disabled={!typed.trim()}
                onClick={() => void send({ type: "issue", email: typed })}
              >
                {issueLabel}
              </Button>
              {!needsEmail && email === null && (
                <Button size="sm" onClick={() => setEmail(data.email)}>
                  Change the email
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setConfirming(false);
                  setEmail(null);
                  setProblem(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
        {problem && (
          <p role="alert" className="mt-3 text-small text-over">
            {problem}
          </p>
        )}
      </Panel>

      <Panel title="Family">
        {data.managedBy ? (
          <p className="text-small text-ink-700">
            {first} is part of{" "}
            {data.managedBy.clientId ? (
              <Link href={`/care/${data.managedBy.clientId}`} className="font-semibold text-accent">
                {data.managedBy.name}
              </Link>
            ) : (
              <span className="font-semibold text-ink-900">{data.managedBy.name}</span>
            )}
            &apos;s family account, which sees {first}&apos;s visits, documents and payments.
          </p>
        ) : (
          <>
            {data.members.length === 0 ? (
              <p className="text-small text-ink-500">No family members on this account.</p>
            ) : (
              <ul className="divide-y divide-border text-small">
                {data.members.map((m) => (
                  <li key={m.clientId} className="flex items-center justify-between gap-3 py-2.5">
                    <Link href={`/care/${m.clientId}`} className="font-semibold text-accent">
                      {m.name}
                    </Link>
                    <span className="text-ink-500">
                      {m.ownLogin ? "Has their own sign-in" : `Managed by ${first}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {canAccept &&
              (data.email && !data.closed ? (
                <ButtonLink
                  size="sm"
                  className="mt-4"
                  href={`/care/referrals/new?patient=1&family=${clientId}`}
                >
                  <UserPlus className="size-4" aria-hidden="true" />
                  Add a family member
                </ButtonLink>
              ) : (
                <p className="mt-3 text-caption text-ink-500">
                  {first} needs a sign-in email before family can be added.
                </p>
              ))}
          </>
        )}
      </Panel>
      {login && (
        <LoginDetails login={login} title="New sign-in details" onClose={() => setLogin(null)} />
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 border-b border-border py-2.5">
      <dt className="w-32 flex-none text-ink-500">{label}</dt>
      <dd className="min-w-0 font-semibold break-words text-ink-900">{children}</dd>
    </div>
  );
}
