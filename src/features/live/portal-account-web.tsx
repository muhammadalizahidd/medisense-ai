"use client";

import { HeartPulse, KeyRound } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { scopeLabel } from "@/lib/live/family";
import type { PortalDto } from "@/lib/live/portal";
import { birthDate, relativeTime, shortDate } from "@/lib/live/time";
import { FlowHeader } from "@/features/admin-flow/ui";
import { EmergencyContactForm, PasswordForm, usePatientSignIn } from "./patient-panels";
import { UpdateForm, UpdateList, updateTitle, type Run, type UpdateKind } from "./portal-forms";
import { ListPanel, RailPanel, statusTone } from "./portal-kit";

export function AccountView({
  d,
  me,
  who,
  run,
  onSaved,
}: {
  d: PortalDto;
  /** The person signed in, whichever record is open. */
  me: { name: string; email: string };
  who: string | null;
  run: Run;
  onSaved: () => void;
}) {
  const p = d.profile;
  const signIn = usePatientSignIn();
  const [editing, setEditing] = useState<UpdateKind | null>(null);
  const [password, setPassword] = useState(false);
  const [emergency, setEmergency] = useState(false);
  const details: [string, string, UpdateKind | "emergency" | null][] = [
    ["Name", p.legalName, null],
    ["Date of birth", p.dob ? birthDate(p.dob) : "", null],
    ["MRN", p.mrn, null],
    ["Mobile", p.phone, "phone"],
    ["Email", p.email, "email"],
    ["Address", p.address, "address"],
    [
      "Emergency contact",
      p.emergency ? `${p.emergency.name} (${p.emergency.relationship}), ${p.emergency.phone}` : "",
      "emergency",
    ],
  ];
  return (
    <div className="space-y-5">
      <FlowHeader
        title={who ? `${who.split(" ")[0]}'s details` : "Account"}
        sub="Our team checks a new mobile, email or address before the record is updated."
        actions={
          <Button onClick={() => setEditing("health")}>
            <HeartPulse className="size-4" aria-hidden="true" />
            Tell us about a health change
          </Button>
        }
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <ListPanel title={who ? `${who}'s details` : "Your details"}>
            <dl className="divide-y divide-border">
              {details.map(([k, v, edit]) => (
                <div
                  key={k}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-3 text-small sm:grid-cols-[180px_minmax(0,1fr)_auto]"
                >
                  <dt className="text-ink-500 max-sm:col-span-2">{k}</dt>
                  <dd className="text-body font-semibold break-words text-ink-900">
                    {v || "Not recorded"}
                  </dd>
                  {edit && (
                    <dd>
                      <Button
                        size="sm"
                        aria-label={
                          edit === "emergency" ? "Change emergency contact" : updateTitle[edit]
                        }
                        onClick={() =>
                          edit === "emergency" ? setEmergency(true) : setEditing(edit)
                        }
                      >
                        Change
                      </Button>
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          </ListPanel>

          {d.updates.length > 0 && (
            <ListPanel title="Changes you sent">
              <UpdateList updates={d.updates} run={run} />
            </ListPanel>
          )}

          <ListPanel title="Consents">
            <ul className="divide-y divide-border">
              {d.consents.map((c) => (
                <li key={c.key} className="flex items-start gap-4 px-5 py-3.5 text-small">
                  <span className="min-w-0 flex-1">
                    <b className="block text-body text-ink-900">{c.label}</b>
                    <span className="text-ink-500">{c.help}</span>
                  </span>
                  <Tag tone={statusTone(c.state)}>{c.state}</Tag>
                </li>
              ))}
            </ul>
          </ListPanel>
        </div>

        <aside className="space-y-5">
          <RailPanel title="Sign-in">
            <dl className="mt-2 divide-y divide-border">
              {[
                ["Signed in as", me.name],
                ["Email", me.email],
                ["Password", signIn.data?.hasPassword ? "Set" : "Not set yet"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="flex-none text-ink-500">{k}</dt>
                  <dd className="min-w-0 text-right font-semibold break-words text-ink-900">{v}</dd>
                </div>
              ))}
            </dl>
            <Button className="mt-2" onClick={() => setPassword(true)}>
              <KeyRound className="size-4" aria-hidden="true" />
              {signIn.data?.hasPassword ? "Change password" : "Set a password"}
            </Button>
          </RailPanel>

          {d.funding && (
            <RailPanel title="Funding">
              <dl className="mt-2 divide-y divide-border">
                {[
                  ["Program", d.funding.program],
                  ["Plan starts", d.funding.start ? shortDate(d.funding.start) : "Not recorded"],
                  ["Plan ends", d.funding.end ? shortDate(d.funding.end) : "Not recorded"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-ink-500">{k}</dt>
                    <dd className="text-right font-semibold text-ink-900">{v}</dd>
                  </div>
                ))}
              </dl>
            </RailPanel>
          )}

          {!who && (
            <RailPanel title="Who can see your record">
              {d.representatives.length === 0 ? (
                <p className="mt-2 text-ink-500">Only you and your care team.</p>
              ) : (
                <ul className="mt-2 divide-y divide-border">
                  {d.representatives.map((r) => (
                    <li key={r.name + r.role} className="flex items-start gap-3 py-3">
                      <Avatar name={r.name} size={36} />
                      <span className="min-w-0 flex-1">
                        <b className="block text-ink-900">{r.name}</b>
                        <span className="block text-ink-500">{r.relationship || r.role}</span>
                        <span className="block text-ink-500">
                          {/* The stored name for this part is older than what it now shows. */}
                          {r.scope.map(scopeLabel).join(", ") || "Limited access"}
                        </span>
                      </span>
                      <Tag tone={statusTone(r.status)}>{r.status}</Tag>
                    </li>
                  ))}
                </ul>
              )}
            </RailPanel>
          )}
          {d.activity.length > 0 && (
            <RailPanel title="Recent activity">
              <ul className="mt-2 divide-y divide-border">
                {d.activity.slice(0, 6).map((a, i) => (
                  <li key={i} className="py-2.5">
                    <span className="block text-ink-900">{a.text}</span>
                    <span className="text-ink-500">{relativeTime(a.at)}</span>
                  </li>
                ))}
              </ul>
            </RailPanel>
          )}
        </aside>
      </div>
      {editing && (
        <Sheet title={updateTitle[editing]} onClose={() => setEditing(null)} size="sm">
          <UpdateForm kind={editing} who={who} run={run} onDone={() => setEditing(null)} />
        </Sheet>
      )}
      {emergency && (
        <Sheet
          title="Emergency contact"
          description="Who we phone if something goes wrong at a visit."
          onClose={() => setEmergency(false)}
          size="sm"
        >
          <EmergencyContactForm
            contact={p.emergency}
            onSaved={() => {
              setEmergency(false);
              onSaved();
            }}
          />
        </Sheet>
      )}
      {password && (
        <Sheet
          title={signIn.data?.hasPassword ? "Change your password" : "Set a password"}
          description="For the account you're signed in with."
          onClose={() => setPassword(false)}
          size="sm"
        >
          <PasswordForm onDone={() => setPassword(false)} />
        </Sheet>
      )}
    </div>
  );
}
