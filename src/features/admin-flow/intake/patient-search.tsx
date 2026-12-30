"use client";

import { Check, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { SearchField } from "@/components/ui/search-field";
import { api } from "@/lib/live/client";
import type { PatientMatchDto } from "@/lib/live/intake";

export type PatientHit = PatientMatchDto;

/** Finds someone who already has a record, by name, record number, phone or date of birth. */
export function PatientSearch({
  label,
  hint,
  chosen: given,
  onPick,
}: {
  label: string;
  hint: string;
  /** Already chosen on the way here, such as from a patient's page. */
  chosen?: string;
  onPick: (p: PatientHit | null) => void;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PatientHit[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    if (!given) return;
    api<{ client: { name: string } }>(`/api/care/clients/${given}`)
      .then(({ client }) => setName((x) => x ?? client.name))
      .catch(() => setName((x) => x ?? "The chosen patient"));
  }, [given]);

  const text = q.trim();
  useEffect(() => {
    if (text.length < 2) return;
    let stale = false;
    const timer = setTimeout(() => {
      api<PatientHit[]>(`/api/care/patients/search?q=${encodeURIComponent(text)}`)
        .then((found) => {
          if (stale) return;
          setHits(found);
          setFailed(false);
        })
        .catch(() => !stale && setFailed(true));
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text]);

  if (name)
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-card bg-sunken px-4 py-3 text-small">
        <Check className="size-4 flex-none text-healthy" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-ink-700">
          <b className="text-ink-900">{name}</b>. {hint}
        </p>
        <button
          type="button"
          className="min-h-8 cursor-pointer font-semibold text-accent"
          onClick={() => {
            setName(null);
            setQ("");
            onPick(null);
          }}
        >
          Change
        </button>
      </div>
    );
  return (
    <div className="mt-4">
      <p className="mb-1 text-caption font-semibold text-ink-700">
        {label} <span className="text-over">*</span>
      </p>
      <SearchField
        label={label}
        placeholder="Name, record number, phone or date of birth"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="h-10 w-full"
      />
      {failed && (
        <p className="mt-2 text-small text-over">The search didn&apos;t work. Try again.</p>
      )}
      {text.length >= 2 && hits && (
        <ul className="mt-2 divide-y divide-border rounded-card border border-border">
          {hits.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left hover:bg-sunken"
                onClick={() => {
                  setName(p.name);
                  onPick(p);
                }}
              >
                <UserRound className="size-4 flex-none text-ink-500" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-small font-semibold text-ink-900">{p.name}</span>
                  <span className="block text-caption text-ink-500">
                    {[
                      p.dateOfBirth?.split("-").reverse().join("/"),
                      p.suburb,
                      p.mrn,
                      p.services.join(", ") || "No active service",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {!hits.length && (
            <li className="px-4 py-3 text-small text-ink-500">Nobody matches that.</li>
          )}
        </ul>
      )}
    </div>
  );
}
