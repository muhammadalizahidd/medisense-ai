"use client";

import {
  BadgeDollarSign,
  CalendarDays,
  type LucideIcon,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Wallet,
  Workflow,
} from "lucide-react";
import { createElement } from "react";
import { Tag } from "@/components/ui/tag";
import type { RoleDto } from "@/lib/permissions/types";

/**
 * A role's icon, read from what it may do rather than its name, so a renamed or new role still
 * gets a fitting one. The first match wins: triage marks the clinical lead, and so on.
 */
export function roleIcon(permissions: readonly string[]): LucideIcon {
  const has = (p: string) => permissions.includes(p);
  if (has("referrals.triage")) return Stethoscope;
  if (has("operations.manage")) return Workflow;
  if (has("finance.approve")) return BadgeDollarSign;
  if (has("finance.work")) return Wallet;
  if (has("schedule.manage")) return CalendarDays;
  if (has("referrals.process")) return UserPlus;
  return ShieldCheck;
}

/** One role, compact: its icon and name, what it is for, and how many people and permissions. */
function RoleCard({ role, onOpen }: { role: RoleDto; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${role.name}: open permissions`}
      className="flex h-full w-full cursor-pointer items-start gap-3 rounded-card border border-border bg-surface p-3.5 text-left transition-[border-color,box-shadow] duration-(--duration-fast) hover:border-accent hover:shadow-lift"
    >
      <span className="grid size-10 flex-none place-items-center rounded-control bg-accent-tint text-accent">
        {createElement(roleIcon(role.permissions), { className: "size-5", "aria-hidden": true })}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-small font-semibold text-ink-900">{role.name}</span>
          <Tag tone={role.builtIn ? "outline" : "available"}>
            {role.builtIn ? "Built-in" : "Custom"}
          </Tag>
        </span>
        <span className="line-clamp-1 text-caption text-ink-500">
          {role.description || "No description."}
        </span>
        <span className="mt-1 flex flex-wrap gap-1.5 text-caption font-semibold tabular-nums">
          <span className="rounded-full bg-sunken px-2 py-0.5 text-ink-700">
            {role.memberCount} {role.memberCount === 1 ? "person" : "people"}
          </span>
          <span className="rounded-full bg-accent-tint px-2 py-0.5 text-accent">
            {role.permissions.length} permissions
          </span>
        </span>
      </span>
    </button>
  );
}

const GRID = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

/** Every role as a card. Selecting one opens its permissions. */
export function RolesGrid({
  roles,
  loading,
  onOpen,
}: {
  roles: RoleDto[];
  loading: boolean;
  onOpen: (slug: string) => void;
}) {
  if (loading && roles.length === 0) {
    return (
      <div className={GRID} aria-busy="true">
        <span className="sr-only">Loading roles…</span>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-card bg-sunken motion-reduce:animate-none"
          />
        ))}
      </div>
    );
  }
  return (
    <ul className={GRID}>
      {roles.map((role) => (
        <li key={role.slug}>
          <RoleCard role={role} onOpen={() => onOpen(role.slug)} />
        </li>
      ))}
    </ul>
  );
}
