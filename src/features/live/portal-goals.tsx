import { Tag, type TagTone } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { goalProgress, type GoalResult, type PortalPlan } from "@/lib/live/portal";

const resultTone: Record<GoalResult, TagTone> = {
  "": "neutral",
  Achieved: "healthy",
  "Partly achieved": "watch",
  "Not achieved": "neutral",
  Changed: "neutral",
  Stopped: "neutral",
};

/**
 * How a goal stands: its recorded result, or while it is still being worked on, whether it moved.
 * An ended goal with no recorded result gets no label, because where it ended is already shown.
 */
export function goalStanding(
  g: PortalPlan["goals"][number],
  over: boolean,
): { label: string; tone: TagTone } | null {
  if (g.result) return { label: g.result, tone: resultTone[g.result] };
  if (over) return null;
  return goalProgress(g).moved
    ? { label: "Moving forward", tone: "healthy" }
    : { label: "Just started", tone: "neutral" };
}

/** "1 times a week" reads as "Once a week", "0.5 times a week" as "Every 2 weeks". */
export function friendlyFrequency(f: string) {
  const m = /^([\d.]+)\s*times? a week$/i.exec(f.trim());
  if (!m) return f;
  const n = Number(m[1]);
  if (n === 1) return "Once a week";
  if (n === 2) return "Twice a week";
  if (n > 0 && n < 1) return `Every ${Math.round(1 / n)} weeks`;
  return `${n} times a week`;
}

/** Where a goal started, where it is now and where it's heading. */
export function GoalProgress({
  g,
  sub,
  over = false,
}: {
  g: PortalPlan["goals"][number];
  sub?: string;
  /** The plan has ended, so this is where the goal finished. */
  over?: boolean;
}) {
  const { percent } = goalProgress(g);
  const standing = goalStanding(g, over);
  const value = (v: string) => (v ? `${v}${g.unit ? ` ${g.unit}` : ""}` : "Not recorded yet");
  const line = sub ?? (g.title ? g.description : "");
  return (
    <>
      <div className="flex items-start gap-3">
        <span className="min-w-0 flex-1">
          <b className="block text-body text-ink-900">{g.title || g.description}</b>
          {line && <span className="block text-small text-ink-500">{line}</span>}
        </span>
        {standing && <Tag tone={standing.tone}>{standing.label}</Tag>}
      </div>
      {percent !== null && (
        <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
          <div className="h-full rounded-full bg-accent-fill" style={{ width: `${percent}%` }} />
        </div>
      )}
      <dl className="mt-3 grid grid-cols-3 gap-4 text-body text-ink-900">
        {[
          ["Started at", g.baseline],
          [over ? "Ended at" : "Now", g.current],
          ["Goal", g.target],
        ].map(([k, v], i) => (
          <div key={k} className={cn(i === 1 && "text-center", i === 2 && "text-right")}>
            <dt className="text-small text-ink-500">{k}</dt>
            <dd className={cn("break-words", i === 1 && "font-semibold")}>{value(v ?? "")}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
