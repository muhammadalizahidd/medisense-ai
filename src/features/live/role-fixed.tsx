import { Check, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UserAccountDto } from "@/lib/live/types";
import { isSuperAdmin, SUPER_ADMIN_ROLE } from "@/lib/permissions/can";

/** Access that comes with the kind of login, not from a role, so there is nothing to switch. */
export const FIXED = [
  {
    id: "super-admin",
    name: SUPER_ADMIN_ROLE,
    note: "Can do everything",
    about: "The owner of the platform. There is always exactly one.",
    can: [
      "Open every page and every app",
      "Create users and choose their roles",
      "Change what each role can do",
      "Turn AI on or off for everyone",
    ],
    why: "Super Admin can't be switched off or given as a role. To hand it to somebody else, use Transfer Super Admin at the top of this page.",
  },
  {
    id: "therapist",
    name: "Therapist",
    note: "Same for every therapist",
    about: "Everyone who sees patients. It comes with a therapist login.",
    can: [
      "See their own patients, visits and calendar",
      "Write and sign their own notes, assessments and plans",
      "Message their patients and the office",
      "Use the therapist app, and the patient app to show how it works",
    ],
    why: "A therapist only ever sees their own patients. That protects patient records, so it is the same for every therapist and has no switches. If somebody also does office work, create an office staff login for them and give it a role.",
  },
] as const;
export type FixedId = (typeof FIXED)[number]["id"];

export function FixedAccess({
  id,
  users,
  onTherapists,
}: {
  id: FixedId;
  users?: UserAccountDto[];
  onTherapists?: () => void;
}) {
  const f = FIXED.find((x) => x.id === id) ?? FIXED[0];
  const owner = users?.find((u) => isSuperAdmin(u.staffRoles));
  const therapists = users?.filter((u) => u.kind === "Therapist").length;
  return (
    <section className="rounded-card border border-border bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-h2 font-bold text-ink-900">{f.name}</h2>
          <p className="text-small text-ink-700">{f.about}</p>
        </div>
        {id === "therapist" && onTherapists && (
          <Button size="sm" onClick={onTherapists}>
            See {therapists ?? "the"} therapists
          </Button>
        )}
      </header>
      <div className="space-y-4 p-5">
        {id === "super-admin" && owner && (
          <p className="text-small text-ink-900">
            Held by <b>{owner.name}</b>
          </p>
        )}
        <ul className="grid gap-x-6 gap-y-2.5 text-small text-ink-900 sm:grid-cols-2">
          {f.can.map((x) => (
            <li key={x} className="flex gap-2">
              <Check className="mt-0.5 size-4 flex-none text-healthy" aria-hidden="true" />
              {x}
            </li>
          ))}
        </ul>
        <p className="flex gap-2.5 rounded-card bg-sunken px-4 py-3 text-small text-ink-700">
          <Lock className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          {f.why}
        </p>
      </div>
    </section>
  );
}
