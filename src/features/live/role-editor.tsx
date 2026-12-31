"use client";

import {
  CalendarDays,
  ChartColumn,
  ChevronDown,
  IdCard,
  Inbox,
  Landmark,
  LayoutGrid,
  Lock,
  MessagesSquare,
  PencilLine,
  Receipt,
  RotateCcw,
  Stethoscope,
  Trash2,
  TriangleAlert,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { createElement, useState } from "react";
import { Button } from "@/components/ui/button";
import { toneTile } from "@/components/ui/page-title";
import { SearchField } from "@/components/ui/search-field";
import { Switch } from "@/components/ui/switch";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import type { UserAccountDto } from "@/lib/live/types";
import type { PageTone } from "@/lib/page-look";
import { alwaysEnforced } from "@/lib/permissions/always-enforced";
import {
  defaultPermissionsFor,
  enforcedPermissions,
  permissionGroups,
  permissions,
  type BuiltInRoleSlug,
  type PermissionDef,
  type PermissionGroup,
} from "@/lib/permissions/catalogue";
import {
  areaWords,
  changeSummary,
  levelOf,
  matches,
  reportMatrix,
  sameSet,
  setMany,
  toggled,
  type Level,
} from "@/lib/permissions/role-view";
import type { RoleDto } from "@/lib/permissions/types";
import { roleIcon } from "./role-icon";
import { RolePeople } from "./role-people";
import { DeleteSheet, DetailsSheet, ReviewSheet } from "./role-sheets";

const AREA_LOOK: Record<PermissionGroup, { icon: LucideIcon; tone: PageTone }> = {
  "Roles and apps": { icon: LayoutGrid, tone: "blue" },
  "Referrals and intake": { icon: Inbox, tone: "teal" },
  "Scheduling and therapists": { icon: CalendarDays, tone: "blue" },
  "Clinical records and oversight": { icon: Stethoscope, tone: "violet" },
  Funding: { icon: Landmark, tone: "green" },
  "Finance and billing": { icon: Receipt, tone: "green" },
  "Operations and approvals": { icon: Workflow, tone: "orange" },
  "People and HR": { icon: IdCard, tone: "teal" },
  Messages: { icon: MessagesSquare, tone: "blue" },
  Reports: { icon: ChartColumn, tone: "violet" },
};

const LEVELS: { id: Level; label: string }[] = [
  { id: "none", label: "None" },
  { id: "some", label: "Some" },
  { id: "full", label: "Full" },
];

const inArea = (group: PermissionGroup) => permissions.filter((p) => p.group === group);
const STAFF_APP = "app.admin";

/** One role: its name, who has it, then each area of the platform with how much of it they may use. */
export function RoleEditor({
  role,
  roles,
  users,
  held,
  changes,
  superAdmin,
  editable,
  reviewing,
  onReviewing,
  onHeld,
  onChanged,
  onDeleted,
}: {
  role: RoleDto;
  roles: RoleDto[];
  users?: UserAccountDto[];
  /** What the role allows, with the changes not saved yet. */
  held: ReadonlySet<string>;
  changes: number;
  /** Only the Super Admin renames, resets or deletes a role, or gives it to people. */
  superAdmin: boolean;
  editable: (id: string) => boolean;
  reviewing: boolean;
  onReviewing: (open: boolean) => void;
  onHeld: (next: ReadonlySet<string> | null) => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<PermissionGroup | null>(null);
  const [sheet, setSheet] = useState<"details" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const standard = role.builtIn ? defaultPermissionsFor(role.slug as BuiltInRoleSlug) : null;
  const atStandard = standard ? sameSet(new Set(role.permissions), standard) : true;
  const { added, removed } = changeSummary(role.permissions, held);
  const searching = query.trim() !== "";
  const areas = permissionGroups
    .map((group) => ({
      group,
      all: inArea(group),
      found: inArea(group).filter((p) => matches(p, held, query, "all")),
    }))
    .filter((a) => !searching || a.found.length > 0);
  // Without the staff app nothing else on the role can be used, which is easy to miss.
  const closed = !held.has(STAFF_APP) && [...held].some((id) => !id.startsWith("app."));

  const toggle = (id: string) => editable(id) && onHeld(toggled(held, id));
  const setAll = (all: PermissionDef[], on: boolean) =>
    onHeld(setMany(held, all.map((p) => p.id).filter(editable), on));

  async function reset() {
    setBusy(true);
    try {
      await api(`/api/care/roles/${role.slug}/reset`, { method: "POST" });
      toast(`${role.name} is back to its standard set`);
      onChanged();
    } catch (e) {
      toast("Couldn't reset the role", { detail: e instanceof Error ? e.message : undefined });
    }
    setBusy(false);
  }

  return (
    <div className="min-w-0 space-y-4">
      <section aria-label={role.name} className="rounded-card border border-border bg-surface">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
          <span
            aria-hidden="true"
            className="grid size-11 flex-none place-items-center rounded-control bg-accent-fill text-on-accent"
          >
            {createElement(roleIcon(role.permissions), { className: "size-5.5" })}
          </span>
          <div className="min-w-0 flex-1 basis-60">
            <h2 className="text-h2 leading-tight font-bold text-ink-900">{role.name}</h2>
            <p className="text-small text-ink-700">{role.description || "No description yet."}</p>
          </div>
          {superAdmin && (
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" onClick={() => setSheet("details")}>
                <PencilLine className="size-4" aria-hidden="true" />
                Rename
              </Button>
              {role.builtIn && !atStandard && (
                <Button
                  size="sm"
                  disabled={changes > 0}
                  loading={busy}
                  title={changes > 0 ? "Save or discard your changes first" : undefined}
                  onClick={() => void reset()}
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Reset to standard
                </Button>
              )}
              {!role.builtIn && (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={role.memberCount > 0}
                  title={
                    role.memberCount > 0 ? "Take this role away from everyone first" : undefined
                  }
                  onClick={() => setSheet("delete")}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Delete
                </Button>
              )}
            </div>
          )}
        </div>
        {superAdmin && users && (
          <RolePeople role={role} roles={roles} users={users} onChanged={onChanged} />
        )}
      </section>

      <section
        aria-labelledby="role-can"
        className="overflow-hidden rounded-card border border-border bg-surface"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-5 py-3">
          <div className="min-w-0 flex-1 basis-64">
            <h3 id="role-can" className="text-section font-semibold text-ink-900">
              What this role can do
            </h3>
            <p className="text-small text-ink-500">
              {superAdmin
                ? "Pick None, Some or Full for each area. Open an area to choose exactly."
                : "You can switch the apps you have yourself. The rest is up to the Super Admin."}
            </p>
          </div>
          <SearchField
            label="Find a permission"
            placeholder="Find a permission"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 w-60 max-sm:w-full"
          />
        </div>
        {closed && (
          <div className="flex flex-wrap items-center gap-3 border-b border-border bg-watch-bg px-5 py-2.5 text-small text-ink-900">
            <TriangleAlert className="size-4 flex-none text-watch" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              This role can&apos;t open the staff app, so nothing below it will work yet.
            </span>
            {editable(STAFF_APP) && (
              <Button size="sm" onClick={() => toggle(STAFF_APP)}>
                Turn on the staff app
              </Button>
            )}
          </div>
        )}
        {areas.length === 0 ? (
          <p className="px-5 py-10 text-center text-small text-ink-500">
            No permission matches that.{" "}
            <button
              type="button"
              className="cursor-pointer font-semibold text-accent"
              onClick={() => setQuery("")}
            >
              Show everything
            </button>
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {areas.map(({ group, all, found }) => (
              <Area
                key={group}
                group={group}
                all={all}
                shown={found}
                searching={searching}
                query={query}
                held={held}
                saved={role.permissions}
                editable={editable}
                open={searching || open === group}
                onOpen={() => setOpen((x) => (x === group ? null : group))}
                onLevel={(level) => {
                  if (level === "some") setOpen(group);
                  else setAll(all, level === "full");
                }}
                onToggle={toggle}
              />
            ))}
          </ul>
        )}
      </section>

      <details className="overflow-hidden rounded-card border border-border bg-surface">
        <summary className="flex cursor-pointer items-center gap-2 px-5 py-3 text-small font-semibold text-ink-900">
          <Lock className="size-4 text-ink-500" aria-hidden="true" />
          Rules no role can change ({alwaysEnforced.length})
        </summary>
        <ul className="grid gap-x-8 px-5 pb-3 lg:grid-cols-2">
          {alwaysEnforced.map((rule) => (
            <li key={rule.title} className="border-t border-border py-2.5">
              <p className="text-small font-semibold text-ink-900">{rule.title}</p>
              <p className="text-caption text-ink-500">{rule.detail}</p>
            </li>
          ))}
        </ul>
      </details>

      {changes > 0 && (
        <div
          role="status"
          className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-card border border-accent bg-surface px-5 py-3 shadow-overlay max-md:bottom-20 md:pr-32"
        >
          <p className="min-w-0 flex-1 basis-60 text-small text-ink-900">
            <b>
              {changes} {changes === 1 ? "change" : "changes"} not saved yet.
            </b>{" "}
            Nothing changes for {role.name} until you save.
          </p>
          <div className="flex gap-2">
            <Button onClick={() => onHeld(null)}>Discard</Button>
            <Button variant="primary" onClick={() => onReviewing(true)}>
              Review and save
            </Button>
          </div>
        </div>
      )}

      {reviewing && changes > 0 && (
        <ReviewSheet
          role={role}
          added={added.map((p) => p.label)}
          removed={removed.map((p) => p.label)}
          permissionsToSave={permissions.filter((p) => held.has(p.id)).map((p) => p.id)}
          onClose={() => onReviewing(false)}
          onSaved={() => {
            onReviewing(false);
            onHeld(null);
            onChanged();
          }}
        />
      )}
      {sheet === "details" && (
        <DetailsSheet
          role={role}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            onChanged();
          }}
        />
      )}
      {sheet === "delete" && (
        <DeleteSheet role={role} onClose={() => setSheet(null)} onDeleted={onDeleted} />
      )}
    </div>
  );
}

function Area({
  group,
  all,
  shown,
  searching,
  query,
  held,
  saved,
  editable,
  open,
  onOpen,
  onLevel,
  onToggle,
}: {
  group: PermissionGroup;
  all: PermissionDef[];
  shown: PermissionDef[];
  searching: boolean;
  query: string;
  held: ReadonlySet<string>;
  saved: readonly string[];
  editable: (id: string) => boolean;
  open: boolean;
  onOpen: () => void;
  onLevel: (level: Level) => void;
  onToggle: (id: string) => void;
}) {
  const { icon: Icon, tone } = AREA_LOOK[group];
  const words = areaWords[group];
  const level = levelOf(
    held,
    all.map((p) => p.id),
  );
  const n = all.filter((p) => held.has(p.id)).length;
  const changed = all.some((p) => held.has(p.id) !== saved.includes(p.id));
  const canSetAll = all.every((p) => editable(p.id));
  const body = `area-${group.replace(/\W+/g, "-").toLowerCase()}`;
  const was = new Set(saved);
  return (
    <li>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-2.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={body}
          disabled={searching}
          onClick={onOpen}
          className="group flex min-w-0 flex-1 basis-72 cursor-pointer items-center gap-3 text-left disabled:cursor-default"
        >
          <span
            aria-hidden="true"
            className={cn(
              "grid size-9 flex-none place-items-center rounded-control",
              level === "none" ? "bg-sunken text-ink-500" : toneTile[tone],
            )}
          >
            <Icon className="size-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 text-body font-semibold text-ink-900 group-enabled:group-hover:text-accent">
              {words.title}
              {changed && <Tag tone="watch">Not saved yet</Tag>}
            </span>
            <span className="block text-small text-ink-500">{words.about}</span>
          </span>
          <span className="flex-none text-caption text-ink-500 tabular-nums">
            {n} of {all.length}
          </span>
          {!searching && (
            <ChevronDown
              className={cn(
                "size-4 flex-none text-ink-500 transition-transform",
                open && "rotate-180",
              )}
              aria-hidden="true"
            />
          )}
        </button>
        <div
          role="radiogroup"
          aria-label={`${words.title}: how much`}
          className="flex flex-none rounded-control border border-border bg-sunken p-0.5"
        >
          {LEVELS.map((l) => {
            const on = level === l.id;
            return (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!canSetAll && !on}
                onClick={() => onLevel(l.id)}
                className={cn(
                  "h-8 w-15 cursor-pointer rounded-control text-small disabled:cursor-not-allowed disabled:opacity-50",
                  on
                    ? l.id === "none"
                      ? "bg-surface font-semibold text-ink-900 shadow-hairline"
                      : "bg-accent-fill font-semibold text-on-accent"
                    : "font-medium text-ink-700 enabled:hover:text-ink-900",
                )}
              >
                {l.label}
              </button>
            );
          })}
        </div>
      </div>
      {open && (
        <div id={body} className="border-t border-border bg-sunken px-5 py-3">
          {group === "Reports" ? (
            <Reports held={held} was={was} query={query} editable={editable} onToggle={onToggle} />
          ) : (
            <ul className="grid gap-x-8 lg:grid-cols-2">
              {shown.map((p) => (
                <PermissionRow
                  key={p.id}
                  p={p}
                  on={held.has(p.id)}
                  changed={held.has(p.id) !== was.has(p.id)}
                  disabled={!editable(p.id)}
                  onToggle={() => onToggle(p.id)}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

/** One permission. The words switch it too, so the target is the whole row. */
function PermissionRow({
  p,
  on,
  changed,
  disabled,
  onToggle,
}: {
  p: PermissionDef;
  on: boolean;
  changed: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <li
      className={cn("flex items-start gap-3 py-2.5", !disabled && "cursor-pointer")}
      onClick={(e) => {
        if (!disabled && !(e.target as HTMLElement).closest("button")) onToggle();
      }}
    >
      <Switch on={on} label={p.label} onToggle={onToggle} disabled={disabled} />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 text-small font-semibold text-ink-900">
          {p.label}
          {changed && <Tag tone="watch">{on ? "Adding" : "Removing"}</Tag>}
          {!enforcedPermissions.includes(p.id) && <Tag tone="neutral">Not used yet</Tag>}
        </span>
        <span className="block text-caption text-ink-500">{p.description}</span>
      </span>
    </li>
  );
}

/** Reports by subject: the totals, and the rows behind them. */
function Reports({
  held,
  was,
  query,
  editable,
  onToggle,
}: {
  held: ReadonlySet<string>;
  was: ReadonlySet<string>;
  query: string;
  editable: (id: string) => boolean;
  onToggle: (id: string) => void;
}) {
  const { rows, extras } = reportMatrix(held, query);
  const cell = (id: string, label: string) => (
    <td className="px-2 py-1.5 text-center">
      <span
        className={cn(
          "inline-flex rounded-full p-0.5",
          held.has(id) !== was.has(id) && "bg-watch-bg",
        )}
      >
        <Switch
          on={held.has(id)}
          label={label}
          disabled={!editable(id)}
          onToggle={() => onToggle(id)}
        />
      </span>
    </td>
  );
  return (
    <div className="grid items-start gap-x-8 gap-y-3 lg:grid-cols-2">
      {rows.length > 0 && (
        <table className="w-full text-small">
          <thead>
            <tr className="text-caption text-ink-500">
              <th scope="col" className="py-1.5 text-left font-medium">
                Reports about
              </th>
              <th scope="col" className="w-24 px-2 py-1.5 font-medium">
                See totals
              </th>
              <th scope="col" className="w-24 px-2 py-1.5 font-medium">
                See each row
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.domain}>
                <th scope="row" className="py-1.5 text-left font-medium text-ink-900">
                  {r.domain === "Participants" ? "Patients" : r.domain}
                </th>
                {cell(r.readId, `See ${r.domain} totals`)}
                {cell(r.detailId, `See each ${r.domain} row`)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {extras.length > 0 && (
        <ul>
          {extras.map((p) => (
            <PermissionRow
              key={p.id}
              p={p}
              on={held.has(p.id)}
              changed={held.has(p.id) !== was.has(p.id)}
              disabled={!editable(p.id)}
              onToggle={() => onToggle(p.id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
