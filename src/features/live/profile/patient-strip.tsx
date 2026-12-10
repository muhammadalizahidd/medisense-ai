import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { Tag } from "@/components/ui/tag";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

/**
 * Who this is about, kept at the top of every screen that works on one patient so the context
 * never changes. Chips are passed in, so a screen only shows what its viewer may see.
 */
export function PatientStrip({
  name,
  mrn,
  detail,
  riskFlagged,
  chips,
  trailing,
}: {
  name: string;
  mrn?: string;
  detail?: string;
  riskFlagged?: boolean;
  chips?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <section
      aria-label="Patient"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-border bg-surface px-5 py-4"
    >
      <span
        aria-hidden="true"
        className="flex size-11 flex-none items-center justify-center rounded-full bg-accent-tint text-small font-semibold text-accent"
      >
        {initials(name)}
      </span>
      <div className="min-w-0">
        <p className="text-section text-ink-900">{name}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-caption text-ink-500">
          {mrn && <span className="font-mono">{mrn}</span>}
          {detail && <span>{detail}</span>}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {riskFlagged && (
          <Tag tone="over">
            <ShieldAlert className="size-3" aria-hidden="true" /> Risk flagged
          </Tag>
        )}
        {chips}
      </div>
      {trailing && <div className="ml-auto flex items-center gap-2">{trailing}</div>}
    </section>
  );
}
