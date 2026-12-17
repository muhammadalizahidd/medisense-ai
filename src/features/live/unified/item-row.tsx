"use client";

import { Star } from "lucide-react";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import {
  blankItem,
  itemDone,
  itemHelpLevels,
  itemSources,
  itemSummary,
  unitSuggestions,
  type ItemResult,
} from "@/lib/live/assess-items";
import { Chip, Lab, Pills } from "./bits";
import { useUnified } from "./context";

/** One activity of an area: closed it shows the result, open it takes it. */
export function ItemFields({ id, name }: { id: string; name: string }) {
  const { f, item, locked } = useUnified();
  const r = f.items[id] ?? blankItem;
  // Answered before activities had results: still shown, never overwritten.
  const earlier = f.answers[id];
  const skipped = r.how === "Not assessed";
  // Re-mounts when the saved value changes, so a change from elsewhere shows.
  const keyOfField = (key: "reason" | "value" | "unit" | "conditions" | "note") =>
    `${id}-${key}-${r[key]}`;
  const field = (key: "reason" | "value" | "unit" | "conditions" | "note") => ({
    defaultValue: r[key],
    disabled: locked,
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
      const next = e.target.value.trim();
      if (next !== r[key]) item(id, { [key]: next });
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") e.currentTarget.blur();
    },
  });
  const set = (p: Partial<ItemResult>) => item(id, p as Parameters<typeof item>[1]);
  return (
    <div>
      {typeof earlier === "string" && earlier && !itemDone(f.items[id]) && (
        <p className="mb-2 text-small text-ink-500">Recorded earlier: {earlier}</p>
      )}
      <Lab>Help needed</Lab>
      <Pills
        tick={false}
        label={`Help needed: ${name}`}
        options={itemHelpLevels}
        value={r.help}
        disabled={locked || skipped}
        onChange={(v) => set({ help: String(v) })}
      />
      <Lab>How you know</Lab>
      <Pills
        tick={false}
        label={`How you know: ${name}`}
        options={itemSources}
        value={r.how}
        disabled={locked}
        onChange={(v) => set({ how: String(v) })}
      />
      {skipped ? (
        <>
          <Lab>Why it wasn&apos;t assessed</Lab>
          <input
            key={keyOfField("reason")}
            {...field("reason")}
            className={inputClass}
            aria-label={`Why ${name} wasn't assessed`}
            placeholder="For example, patient too tired"
            maxLength={200}
          />
        </>
      ) : (
        <>
          <div className="mt-4 mb-2 flex flex-wrap items-center gap-2">
            <span className="text-label font-bold tracking-[0.06em] text-ink-500 uppercase">
              Measure
            </span>
            <button
              type="button"
              aria-pressed={r.baseline}
              disabled={locked}
              onClick={() => set({ baseline: !r.baseline })}
              className={cn(
                "inline-flex min-h-6 cursor-pointer items-center gap-1 rounded-full px-2.5 text-caption font-semibold transition-colors duration-(--duration-fast) disabled:cursor-not-allowed",
                r.baseline
                  ? "bg-healthy-bg text-healthy"
                  : "border border-dashed border-border-strong text-ink-500 hover:bg-sunken",
              )}
            >
              <Star className={cn("size-3", r.baseline && "fill-current")} aria-hidden="true" />
              {r.baseline ? "Becomes the goal baseline" : "Use as goal baseline"}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="w-24">
              <input
                key={keyOfField("value")}
                {...field("value")}
                className={inputClass}
                aria-label={`${name}: measured number`}
                placeholder="Number"
                maxLength={40}
              />
            </div>
            <div className="w-56 max-sm:flex-1">
              <input
                key={keyOfField("unit")}
                {...field("unit")}
                className={inputClass}
                aria-label={`${name}: unit`}
                placeholder="Unit, e.g. min"
                list="fi-units"
                maxLength={60}
              />
            </div>
            <div className="min-w-48 flex-1">
              <input
                key={keyOfField("conditions")}
                {...field("conditions")}
                className={inputClass}
                aria-label={`${name}: conditions`}
                placeholder="Conditions, e.g. seated on a shower chair"
                maxLength={200}
              />
            </div>
          </div>
          {Number(r.value) > Number(/\bof (\d+)\b/.exec(r.unit)?.[1] ?? Infinity) && (
            <p role="alert" className="mt-1.5 text-small text-over">
              The number can&apos;t be more than {/\bof (\d+)\b/.exec(r.unit)?.[1]}.
            </p>
          )}
          <datalist id="fi-units">
            {unitSuggestions.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </>
      )}
      <Lab>Note</Lab>
      <input
        key={keyOfField("note")}
        {...field("note")}
        className={inputClass}
        aria-label={`${name}: note`}
        placeholder="What you saw or heard"
        maxLength={600}
      />
    </div>
  );
}

/** What a closed row says on its right: the result, or that it is still to do. */
export function itemStatus(r: ItemResult | undefined, earlier: unknown) {
  const summary = itemDone(r) ? itemSummary(r) : typeof earlier === "string" ? earlier : "";
  return {
    summary,
    status: !summary && <Chip>{r?.help || r?.how ? "Not finished" : "To do"}</Chip>,
  };
}
