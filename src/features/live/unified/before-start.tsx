"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { precautionOptions, presentOptions } from "@/lib/live/ot-flow";
import { AddPill, Lab, Pills } from "./bits";
import { useUnified } from "./context";

const CONSENT = "Consent given";

/** The first choice says what the row is for; the saved value stays the plain option. */
const presentLabel = (x: string) => (x === "Patient" ? "Present: Patient" : x);

/** What the therapist confirms at the door: consent, who is there, and what to be careful about. */
export function BeforeYouStart() {
  const { f, patch, locked } = useUnified();
  return (
    <div className="mt-4 flex flex-col gap-4">
      <div>
        <Lab>Before you start</Lab>
        <div className="flex flex-wrap gap-1.5">
          <Pills
            multi
            label="Consent"
            options={[CONSENT]}
            value={f.consentAssess ? [CONSENT] : []}
            disabled={locked}
            onChange={(v) => patch({ consentAssess: v.length > 0 })}
          />
          <Pills
            multi
            tick={false}
            label="Who is present"
            options={presentOptions.map(presentLabel)}
            value={f.present.map(presentLabel)}
            disabled={locked}
            onChange={(v) => patch({ present: [v].flat().map((x) => x.replace(/^Present: /, "")) })}
          />
        </div>
      </div>
      <Precautions />
    </div>
  );
}

/** The listed precautions, and any the therapist typed themselves. */
function Precautions() {
  const { f, patch, locked } = useUnified();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const listed: readonly string[] = precautionOptions;
  const own = f.precautions.filter((x) => !listed.includes(x));
  const add = () => {
    const x = text.trim();
    if (x && !f.precautions.includes(x))
      patch({ precautions: [...f.precautions.filter((y) => y !== "None"), x] });
    setText("");
    setAdding(false);
  };
  return (
    <div>
      <Lab>History and precautions</Lab>
      <div className="flex flex-wrap items-center gap-1.5">
        <Pills
          multi
          tick={false}
          label="History and precautions"
          options={[...precautionOptions, ...own]}
          value={f.precautions}
          disabled={locked}
          onChange={(v) => patch({ precautions: [v].flat() })}
        />
        {!locked &&
          (adding ? (
            <input
              autoFocus
              className={cn(inputClass, "h-9 w-64 max-w-full")}
              aria-label="Add a precaution"
              placeholder="Type it, then press Enter"
              maxLength={120}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onBlur={add}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setText("");
              }}
            />
          ) : (
            <AddPill disabled={f.precautions.length >= 20} onClick={() => setAdding(true)}>
              <Plus className="size-3.5" aria-hidden="true" /> Add
            </AddPill>
          ))}
      </div>
    </div>
  );
}
