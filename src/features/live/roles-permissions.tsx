"use client";

import { Lock, Plus, ShieldCheck, Stethoscope } from "lucide-react";
import { createElement, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import type { UserAccountDto } from "@/lib/live/types";
import { changeSummary, sameSet } from "@/lib/permissions/role-view";
import type { RoleDto } from "@/lib/permissions/types";
import { RoleEditor } from "./role-editor";
import { FixedAccess, FIXED, type FixedId } from "./role-fixed";
import { roleIcon } from "./role-icon";
import { NewRoleSheet, UnsavedPrompt } from "./role-sheets";

/** Switches changed on one role and not saved yet. */
export type RoleDraft = { slug: string; held: ReadonlySet<string> };

/** Which role is chosen, kept in the address (?role=…) so a refresh or a shared link reopens it. */
function useChosenRole() {
  const [slug, setSlug] = useState<string | null>(null);
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("role");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once after mount
    if (wanted) setSlug(wanted);
  }, []);
  const set = useCallback((next: string | null) => {
    setSlug(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("role", next);
    else url.searchParams.delete("role");
    window.history.replaceState(window.history.state, "", url);
  }, []);
  return [slug, set] as const;
}

const people = (n: number) => (n === 0 ? "Nobody yet" : n === 1 ? "1 person" : `${n} people`);

/**
 * Roles & permissions on one page: choose a role on the left, then see who has it and what it can do
 * on the right. Nothing changes until it is reviewed and saved.
 */
export function RolesPermissions({
  roles,
  users,
  draft,
  onDraft,
  loading,
  onChanged,
  creating,
  onCreatingChange,
  onTherapists,
  superAdmin = true,
  heldApps = [],
}: {
  roles: RoleDto[];
  /** Every account, for giving and taking away a role. Only the Super Admin has the list. */
  users?: UserAccountDto[];
  draft: RoleDraft | null;
  onDraft: (draft: RoleDraft | null) => void;
  loading: boolean;
  onChanged: () => void;
  /** The New role sheet is opened from the page header too, so the parent owns this. */
  creating: boolean;
  onCreatingChange: (open: boolean) => void;
  onTherapists?: () => void;
  /** A role manager who isn't the Super Admin switches only the apps they hold. */
  superAdmin?: boolean;
  heldApps?: readonly string[];
}) {
  const [chosen, setChosen] = useChosenRole();
  /** Somewhere else to go, held until the person says what to do with unsaved changes. */
  const [leaving, setLeaving] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const fixed = FIXED.find((f) => f.id === chosen)?.id ?? null;
  const role = fixed
    ? null
    : (roles.find((r) => r.slug === (chosen ?? draft?.slug)) ?? roles[0] ?? null);
  const at = fixed ?? role?.slug ?? "";
  const held =
    role && draft?.slug === role.slug && !sameSet(draft.held, role.permissions) ? draft.held : null;
  const changes =
    role && held
      ? Object.values(changeSummary(role.permissions, held)).reduce((n, x) => n + x.length, 0)
      : 0;

  useEffect(() => {
    if (!changes) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes]);

  const pick = (to: string) => {
    if (to === at) return;
    if (changes) setLeaving(to);
    else setChosen(to);
  };

  if (loading && roles.length === 0)
    return (
      <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]" role="status">
        <span className="sr-only">Loading roles…</span>
        {[0, 1].map((i) => (
          <div
            key={i}
            className="h-130 animate-pulse rounded-card bg-sunken motion-reduce:animate-none"
          />
        ))}
      </div>
    );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="lg:hidden">
        <Select aria-label="Role" value={at} onChange={(e) => pick(e.target.value)}>
          {roles.map((r) => (
            <option key={r.slug} value={r.slug}>
              {r.name} · {people(r.memberCount)}
            </option>
          ))}
          {FIXED.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} · fixed
            </option>
          ))}
        </Select>
      </div>
      <nav
        aria-label="Roles"
        className="rounded-card border border-border bg-surface p-2 max-lg:hidden"
      >
        <p className="px-2.5 pt-1.5 pb-2 text-small font-semibold text-ink-900">Choose a role</p>
        <ul className="space-y-0.5">
          {roles.map((r) => (
            <li key={r.slug}>
              <RoleButton
                icon={roleIcon(r.permissions)}
                name={r.name}
                note={people(r.memberCount)}
                on={at === r.slug}
                changed={r.slug === role?.slug && changes > 0}
                onClick={() => pick(r.slug)}
              />
            </li>
          ))}
        </ul>
        {superAdmin && (
          <Button
            size="sm"
            variant="ghost"
            className="mt-1 w-full justify-start"
            onClick={() => onCreatingChange(true)}
          >
            <Plus className="size-4" aria-hidden="true" />
            New role
          </Button>
        )}
        <p className="mt-2 flex items-center gap-1.5 border-t border-border px-2.5 pt-3 pb-1.5 text-caption font-semibold text-ink-500">
          <Lock className="size-3.5" aria-hidden="true" />
          Fixed access
        </p>
        <ul className="space-y-0.5">
          {FIXED.map((f) => (
            <li key={f.id}>
              <RoleButton
                icon={f.id === "super-admin" ? ShieldCheck : Stethoscope}
                name={f.name}
                note={f.note}
                on={at === f.id}
                onClick={() => pick(f.id)}
              />
            </li>
          ))}
        </ul>
      </nav>

      {fixed ? (
        <FixedAccess id={fixed as FixedId} users={users} onTherapists={onTherapists} />
      ) : role ? (
        <RoleEditor
          key={role.slug}
          role={role}
          roles={roles}
          users={users}
          held={held ?? new Set(role.permissions)}
          changes={changes}
          superAdmin={superAdmin}
          editable={(id) => superAdmin || (id.startsWith("app.") && heldApps.includes(id))}
          reviewing={reviewing}
          onReviewing={setReviewing}
          onHeld={(next) => onDraft(next && { slug: role.slug, held: next })}
          onChanged={onChanged}
          onDeleted={() => {
            onDraft(null);
            setChosen(null);
            onChanged();
          }}
        />
      ) : (
        <div className="rounded-card border border-dashed border-border-strong p-10 text-center text-body text-ink-500">
          There are no roles yet. Add the first one with New role.
        </div>
      )}

      {leaving && role && (
        <UnsavedPrompt
          roleName={role.name}
          count={changes}
          onKeep={() => setLeaving(null)}
          onDiscard={() => {
            onDraft(null);
            setChosen(leaving);
            setLeaving(null);
          }}
          onSave={() => {
            setLeaving(null);
            setReviewing(true);
          }}
        />
      )}
      {creating && (
        <NewRoleSheet
          roles={roles}
          onClose={() => onCreatingChange(false)}
          onCreated={(slug) => {
            onCreatingChange(false);
            onChanged();
            // Unsaved switches on another role keep their place until they are dealt with.
            if (changes) setLeaving(slug);
            else setChosen(slug);
          }}
        />
      )}
    </div>
  );
}

function RoleButton({
  icon,
  name,
  note,
  on,
  changed = false,
  onClick,
}: {
  icon: ReturnType<typeof roleIcon>;
  name: string;
  note: string;
  on: boolean;
  changed?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-current={on ? "true" : undefined}
      onClick={onClick}
      className={cn(
        "flex w-full cursor-pointer items-center gap-2.5 rounded-control px-2.5 py-1.5 text-left",
        on ? "bg-accent-tint" : "hover:bg-sunken",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-8 flex-none place-items-center rounded-control",
          on ? "bg-accent-fill text-on-accent" : "bg-accent-tint text-accent",
        )}
      >
        {createElement(icon, { className: "size-4" })}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-small font-semibold text-ink-900">{name}</span>
        <span className="block truncate text-caption text-ink-500">
          {changed ? "Not saved yet" : note}
        </span>
      </span>
    </button>
  );
}
