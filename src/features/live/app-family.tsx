"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { AppList, AppRow, AppSection, AppSegmented, AppSheet } from "@/features/mobile/ui";
import { api, ApiError, useResource } from "@/lib/live/client";
import { linkRelationships, scopeLabel, type FamilyDto } from "@/lib/live/family";
import { relativeTime, slotLabel } from "@/lib/live/time";
import { MyRequests, useCareRequests, type OpenRequest } from "./care-requests";
import { TextArea, TextField } from "./form-bits";

type LinkRequest = FamilyDto["requests"][number];
type Relationship = (typeof linkRelationships)[number];
type LinkForm = {
  patientName: string;
  mrn: string;
  dob: string;
  relationship: Relationship;
  note: string;
};

const blank: LinkForm = {
  patientName: "",
  mrn: "",
  dob: "",
  relationship: "Parent or guardian",
  note: "",
};

/** Open a linked patient's record (or go back to your own with null); the app reloads on it. */
async function switchTo(clientId: string | null) {
  try {
    await api("/api/me/patients/active", { body: { clientId } });
    window.location.reload();
  } catch (e) {
    toast(e instanceof ApiError ? e.message : "Couldn't switch patient.", { tone: "error" });
  }
}

/**
 * My Family in the patient app, the same as the web portal's: everyone on the account (switch with
 * one tap), the requests waiting for Medisense, and the form to link someone you care for.
 */
export function AppFamilyView({ onRequest }: { onRequest: (ask: OpenRequest) => void }) {
  const requests = useCareRequests();
  const family = useResource<FamilyDto>("/api/me/patients", (e) => e.type === "care");
  const [form, setForm] = useState<LinkForm | null>(null);
  const [editing, setEditing] = useState<LinkRequest | null>(null);
  const [withdrawing, setWithdrawing] = useState<LinkRequest | null>(null);
  const d = family.data;
  if (!d) return <p className="py-6 text-center text-app-body text-ink-500">Loading…</p>;
  const viewing = d.patients.find((p) => p.active);
  const self = d.patients.some((p) => p.relationship === "Self");
  if (!d.main)
    return (
      <p className="py-6 text-center text-app-body text-ink-700">
        Your care is managed from a family account, so family is added from there.
      </p>
    );

  return (
    <div className="flex flex-col gap-6">
      {viewing && viewing.relationship !== "Self" && (
        <div className="rounded-card border border-accent/30 bg-accent-tint p-4">
          <p className="text-app-body text-ink-900">
            You&apos;re looking at <strong>{viewing.name}</strong>&apos;s record.
          </p>
          {viewing.scope && (
            <p className="mt-1 text-caption text-ink-700">
              Shared: {viewing.scope.map(scopeLabel).join(", ")}
            </p>
          )}
          {self && (
            <Button size="sm" className="mt-3" onClick={() => void switchTo(null)}>
              Back to my own record
            </Button>
          )}
        </div>
      )}

      <AppSection title="On My Account">
        <AppList>
          {d.patients.map((p) => (
            <AppRow
              key={p.clientId}
              leading={<Avatar name={p.name} size={44} kind="patient" />}
              title={p.name}
              titleLines={2}
              subtitle={
                p.nextVisit
                  ? `${p.relationship === "Self" ? "You" : p.relationship} · next ${slotLabel(p.nextVisit.start)}`
                  : p.relationship === "Self"
                    ? "You"
                    : p.relationship
              }
              subtitleLines={2}
              status={p.active ? <Tag tone="healthy">Viewing</Tag> : undefined}
              onClick={
                p.active
                  ? undefined
                  : () => void switchTo(p.relationship === "Self" ? null : p.clientId)
              }
            />
          ))}
        </AppList>
      </AppSection>

      <AppSection title="Add a Family Member">
        <p className="mb-3 text-app-body text-ink-700">
          Someone who isn&apos;t a Medisense patient yet. Our admin team reviews the request.
        </p>
        <Button
          variant="primary"
          className="mb-3 w-full"
          onClick={() => onRequest({ kind: "family" })}
        >
          Add a family member
        </Button>
        <MyRequests requests={requests} only="family" onOpen={onRequest} />
      </AppSection>

      <AppSection title="Link Requests">
        {d.requests.length === 0 ? (
          <p className="text-app-body text-ink-500">
            No requests yet. Requests you send appear here while Medisense checks them.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {d.requests.map((r) => (
              <li key={r.id} className="rounded-card bg-surface p-4 shadow-lift">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-app-row font-bold text-ink-900">{r.patientName}</p>
                    <p className="text-caption text-ink-500">
                      {r.relationship} · asked {relativeTime(r.requestedAt)}
                    </p>
                    {r.reason && <p className="mt-1 text-caption text-ink-700">{r.reason}</p>}
                  </div>
                  <Tag
                    tone={
                      r.status === "Pending"
                        ? "watch"
                        : r.status === "Approved"
                          ? "healthy"
                          : "over"
                    }
                  >
                    {r.status === "Pending" ? "Being checked" : r.status}
                  </Tag>
                </div>
                {r.status === "Pending" && (
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" onClick={() => setEditing(r)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setWithdrawing(r)}>
                      Withdraw
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </AppSection>

      <AppSection title="Link Someone I Care For">
        <p className="mb-3 text-app-body text-ink-700">
          A child, or someone you&apos;re the authorised representative of. Medisense checks the
          details and your relationship before anything is shared.
        </p>
        <Button className="w-full" onClick={() => setForm(blank)}>
          Link an existing patient
        </Button>
      </AppSection>

      {form && (
        <LinkSheet
          title="Link an Existing Patient"
          initial={form}
          submitLabel="Send request"
          onClose={() => setForm(null)}
          onSubmit={async (body) => {
            const r = await api<{ message: string }>("/api/me/patients", { body });
            toast(r.message, { tone: "success" });
            setForm(null);
            family.reload();
          }}
        />
      )}
      {editing && (
        <LinkSheet
          title="Edit My Request"
          initial={{
            patientName: editing.patientName,
            mrn: editing.mrn,
            dob: editing.dob,
            relationship: editing.relationship as Relationship,
            note: editing.note,
          }}
          submitLabel="Save changes"
          onClose={() => setEditing(null)}
          onSubmit={async (body) => {
            const r = await api<{ message: string }>(`/api/me/patients/${editing.id}`, {
              method: "PATCH",
              body,
            });
            toast(r.message, { tone: "success" });
            setEditing(null);
            family.reload();
          }}
        />
      )}
      {withdrawing && (
        <AppSheet title="Withdraw This Request?" onClose={() => setWithdrawing(null)}>
          <p className="text-app-body text-ink-700">
            Medisense will stop checking your request to link {withdrawing.patientName}. You can
            send a new one at any time.
          </p>
          <div className="mt-4 flex gap-2">
            <Button className="flex-1" onClick={() => setWithdrawing(null)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={async () => {
                try {
                  const r = await api<{ message: string }>(`/api/me/patients/${withdrawing.id}`, {
                    method: "DELETE",
                  });
                  toast(r.message, { tone: "success" });
                  family.reload();
                } catch (e) {
                  toast(e instanceof ApiError ? e.message : "Couldn't withdraw the request.", {
                    tone: "error",
                  });
                } finally {
                  setWithdrawing(null);
                }
              }}
            >
              Withdraw
            </Button>
          </div>
        </AppSheet>
      )}
    </div>
  );
}

/** The link request form, for a new request or for correcting a pending one. */
function LinkSheet({
  title,
  initial,
  submitLabel,
  onClose,
  onSubmit,
}: {
  title: string;
  initial: LinkForm;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (body: LinkForm) => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof LinkForm>(k: K, v: LinkForm[K]) => setForm({ ...form, [k]: v });
  return (
    <AppSheet title={title} size="large" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await onSubmit(form);
          } catch (err) {
            toast(err instanceof ApiError ? err.message : "Couldn't send the request.", {
              tone: "error",
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <TextField
          label="Patient's full name"
          required
          value={form.patientName}
          onChange={(v) => set("patientName", v)}
        />
        <TextField
          label="Patient's MRN"
          required
          placeholder="MRN-12112026-0001"
          value={form.mrn}
          onChange={(v) => set("mrn", v.toUpperCase())}
        />
        <TextField
          label="Date of birth"
          type="date"
          required
          max={new Date().toISOString().slice(0, 10)}
          value={form.dob}
          onChange={(v) => set("dob", v)}
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-semibold text-ink-700">My relationship</span>
          <AppSegmented
            label="My relationship"
            value={form.relationship}
            onChange={(v) => set("relationship", v)}
            // Short labels so both fit on a phone; the full words are stored.
            items={linkRelationships.map((r) => ({
              id: r,
              label: r === "Authorised representative" ? "Representative" : r,
            }))}
          />
        </div>
        <TextArea
          label="Anything we should know"
          rows={3}
          assist={false}
          value={form.note}
          onChange={(v) => set("note", v)}
        />
        <Button type="submit" variant="primary" loading={busy} className="min-h-12">
          {submitLabel}
        </Button>
      </form>
    </AppSheet>
  );
}
