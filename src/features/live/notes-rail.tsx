import { Diamond } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { kindLabel, type NoteKind } from "@/lib/live/docs";
import { KindIcon, kindLook } from "./notes-kind";

const card = "rounded-card border border-border bg-surface p-5";

/** The right side of Notes: what AI can draft, the note types with counts, and the rules. */
export function NotesRail({
  draftable,
  onDraft,
  byKind,
}: {
  draftable: number;
  onDraft: () => void;
  byKind: Record<NoteKind, number>;
}) {
  // The four types the screen always lists; review and discharge notes join when there are some.
  const kinds = (Object.keys(kindLabel) as NoteKind[]).filter(
    (k) => ["assessment", "session", "contact", "conference"].includes(k) || byKind[k] > 0,
  );
  return (
    <aside className="flex flex-col gap-4" aria-label="About notes">
      <section data-ai-only className={card}>
        <h2 className="flex flex-wrap items-baseline gap-2 text-section font-bold text-ink-900">
          <Diamond className="size-4 self-center text-accent" aria-hidden="true" />
          AI drafts
          <span className="text-small font-normal text-ink-500">you check, then sign</span>
        </h2>
        <p className="mt-3 text-small text-ink-700">
          Drafts use only this visit&rsquo;s dictation, transcript, ticks and goal results. Each
          sentence links to its source. Nothing is signed for you.
        </p>
        {draftable > 0 && (
          <Button variant="primary" size="sm" className="mt-4" onClick={onDraft}>
            Draft {draftable} more from dictation
          </Button>
        )}
      </section>

      <section className={card}>
        <h2 className="text-h2 font-bold text-ink-900">Note types</h2>
        <ul className="mt-3 flex flex-col">
          {kinds.map((k) => (
            <li
              key={k}
              className="flex items-center justify-between border-b border-dashed border-border py-2 last:border-0"
            >
              <span
                className={`inline-flex h-7 items-center gap-1.5 rounded-tag px-2.5 text-small font-semibold ${kindLook[k].tone}`}
              >
                <KindIcon kind={k} />
                {kindLabel[k]}
              </span>
              <span className="text-small font-semibold text-ink-900 tabular-nums">
                {byKind[k]}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <Rules />
    </aside>
  );
}

function Rules(): ReactNode {
  return (
    <section className={card}>
      <h2 className="text-h2 font-bold text-ink-900">Rules</h2>
      <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-4 text-small text-ink-700">
        <li>Due within 2 business days</li>
        <li>Signing locks the note</li>
        <li>Changes after signing = addendum</li>
        <li>Patients never see clinical notes</li>
      </ul>
    </section>
  );
}
