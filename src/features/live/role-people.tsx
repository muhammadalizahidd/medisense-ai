"use client";

import { Check, UserPlus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { SearchField } from "@/components/ui/search-field";
import { Select } from "@/components/ui/select";
import { Field, Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import type { UserAccountDto } from "@/lib/live/types";
import { isSuperAdmin, SUPER_ADMIN_ROLE } from "@/lib/permissions/can";
import type { RoleDto } from "@/lib/permissions/types";

/** The server keeps Super Admin by itself, so it is never sent with the other roles. */
const rolesOf = (u: UserAccountDto) => u.staffRoles.filter((r) => r !== SUPER_ADMIN_ROLE);
const setRoles = (u: UserAccountDto, staffRoles: string[]) =>
  api(`/api/care/users/${u.id}`, { method: "PATCH", body: { staffRoles } });
/** A new role is stored by its short code, so people are always shown its name. */
const nameOf = (roles: RoleDto[], key: string) => roles.find((r) => r.key === key)?.name ?? key;
const problem = (e: unknown) => (e instanceof Error ? e.message : "Couldn't save.");

/** Who has this role, with a way to give it to somebody and to take it away. */
export function RolePeople({
  role,
  roles,
  users,
  onChanged,
}: {
  role: RoleDto;
  roles: RoleDto[];
  users: UserAccountDto[];
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<UserAccountDto | null>(null);
  const has = users.filter((u) => u.staffRoles.includes(role.key));
  return (
    <section
      aria-labelledby="role-people"
      className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-3"
    >
      <h3 id="role-people" className="mr-1 text-small font-semibold text-ink-900">
        Who has this role
      </h3>
      {has.length === 0 && <span className="text-small text-ink-500">Nobody yet.</span>}
      <ul className="contents">
        {has.map((u) => (
          <li
            key={u.id}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-surface pr-1 pl-1 text-small text-ink-900"
          >
            <Avatar name={u.name} size={26} kind="staff" />
            <span className="font-medium">
              {u.name}
              {u.status === "Deactivated" && (
                <span className="font-normal text-ink-500"> (deactivated)</span>
              )}
            </span>
            <button
              type="button"
              aria-label={`Take ${role.name} away from ${u.name}`}
              onClick={() => setRemoving(u)}
              className="grid size-7 cursor-pointer place-items-center rounded-full text-ink-500 hover:bg-sunken hover:text-over"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <Button size="sm" onClick={() => setAdding(true)}>
        <UserPlus className="size-4" aria-hidden="true" />
        Give to someone
      </Button>
      {adding && (
        <GiveSheet
          role={role}
          roles={roles}
          users={users.filter(
            (u) =>
              u.kind === "Office staff" &&
              u.status !== "Deactivated" &&
              !u.staffRoles.includes(role.key),
          )}
          onClose={() => setAdding(false)}
          onChanged={onChanged}
        />
      )}
      {removing && (
        <TakeAwaySheet
          role={role}
          roles={roles}
          user={removing}
          onClose={() => setRemoving(null)}
          onChanged={onChanged}
        />
      )}
    </section>
  );
}

function GiveSheet({
  role,
  roles,
  users,
  onClose,
  onChanged,
}: {
  role: RoleDto;
  roles: RoleDto[];
  users: UserAccountDto[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = query.trim().toLowerCase();
  const shown = users.filter((u) => !q || `${u.name} ${u.email}`.toLowerCase().includes(q));

  async function save() {
    setBusy(true);
    setError(null);
    const chosen = users.filter((u) => picked.includes(u.id));
    let saved = 0;
    try {
      for (const u of chosen) {
        await setRoles(u, [...rolesOf(u), role.key]);
        saved += 1;
      }
      toast(
        chosen.length === 1
          ? `${chosen[0]?.name} now has ${role.name}`
          : `${chosen.length} people now have ${role.name}`,
        { detail: "Their menu changes on their next page." },
      );
      onChanged();
      onClose();
    } catch (e) {
      setError(
        saved ? `${problem(e)} ${saved} of ${chosen.length} were saved before that.` : problem(e),
      );
      setPicked(chosen.slice(saved).map((u) => u.id));
      if (saved) onChanged();
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={`Give ${role.name} to someone`}
      description="They keep the roles they already have. This adds to them."
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" disabled={busy || !picked.length} onClick={() => void save()}>
            {busy
              ? "Saving…"
              : picked.length > 1
                ? `Give to ${picked.length} people`
                : "Give this role"}
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {users.length > 6 && (
          <SearchField
            label="Search office staff"
            placeholder="Name or email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full"
          />
        )}
        {error && (
          <p role="alert" className="text-small font-medium text-over">
            {error}
          </p>
        )}
        {shown.length === 0 ? (
          <p className="rounded-card border border-dashed border-border-strong p-6 text-center text-small text-ink-500">
            {users.length
              ? "Nobody matches that."
              : "Everyone in the office already has this role. Create a user to add someone new."}
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-card border border-border">
            {shown.map((u) => {
              const on = picked.includes(u.id);
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() =>
                      setPicked((x) => (on ? x.filter((id) => id !== u.id) : [...x, u.id]))
                    }
                    className={cn(
                      "flex min-h-14 w-full cursor-pointer items-center gap-3 px-3.5 py-2 text-left",
                      on ? "bg-accent-tint" : "hover:bg-sunken",
                    )}
                  >
                    <Avatar name={u.name} size={34} kind="staff" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-small font-semibold text-ink-900">
                        {u.name}
                      </span>
                      <span className="block truncate text-caption text-ink-500">
                        {u.staffRoles.map((k) => nameOf(roles, k)).join(", ") || "No role yet"}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "grid size-5 flex-none place-items-center rounded-tag border",
                        on
                          ? "border-accent-fill bg-accent-fill text-on-accent"
                          : "border-border-strong",
                      )}
                    >
                      {on && <Check className="size-3.5" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/** Everyone needs at least one role, so taking away somebody's only one asks what they get instead. */
function TakeAwaySheet({
  role,
  roles,
  user,
  onClose,
  onChanged,
}: {
  role: RoleDto;
  roles: RoleDto[];
  user: UserAccountDto;
  onClose: () => void;
  onChanged: () => void;
}) {
  const rest = rolesOf(user).filter((r) => r !== role.key);
  const only = rest.length === 0 && !isSuperAdmin(user.staffRoles);
  const [instead, setInstead] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await setRoles(user, only ? [instead] : rest);
      toast(`${user.name} no longer has ${role.name}`, {
        detail: "Their menu changes on their next page.",
      });
      onChanged();
      onClose();
    } catch (e) {
      setError(problem(e));
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={`Take ${role.name} away from ${user.name}?`}
      description={
        only
          ? `This is ${user.name}'s only role, and everyone needs at least one.`
          : rest.length
            ? `They keep ${rest.map((k) => nameOf(roles, k)).join(", ")}.`
            : "They stay the Super Admin."
      }
      onClose={onClose}
      footer={
        <>
          <Button
            variant="soft-danger"
            disabled={busy || (only && !instead)}
            onClick={() => void save()}
          >
            {busy ? "Saving…" : only ? "Swap the role" : "Take it away"}
          </Button>
          <Button onClick={onClose}>Keep it</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {only && (
          <Field label="Give them this role instead">
            <Select
              aria-label="Give them this role instead"
              value={instead}
              onChange={(e) => setInstead(e.target.value)}
            >
              <option value="">Choose a role</option>
              {roles
                .filter((r) => r.key !== role.key)
                .map((r) => (
                  <option key={r.slug} value={r.key}>
                    {r.name}
                  </option>
                ))}
            </Select>
          </Field>
        )}
        {error && (
          <p role="alert" className="text-small font-medium text-over">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  );
}
