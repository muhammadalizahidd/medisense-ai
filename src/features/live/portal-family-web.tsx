"use client";

import { CalendarDays, UserPlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Avatar } from "@/components/ui/premium";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/live/client";
import {
  accessScopes,
  linkRelationships,
  scopeLabel,
  type FamilyDto,
  type FamilyPatientDto,
} from "@/lib/live/family";
import { relativeTime, slotLabel } from "@/lib/live/time";
import { Empty, FlowHeader } from "@/features/admin-flow/ui";
import { Skeleton } from "./bits";
import { MyRequests, useCareRequests, type OpenRequest } from "./care-requests";
import { TextArea, TextField } from "./form-bits";
import { RequestSheet } from "./patient-starter";
import { ListPanel } from "./portal-kit";

/** Switch the session to another patient on this account, then load everything for them. */
export async function switchTo(clientId: string | null, page = window.location.pathname) {
  try {
    await api("/api/me/patients/active", { body: { clientId } });
    window.location.replace(page);
  } catch (e) {
    toast(e instanceof ApiError ? e.message : "Couldn't switch patient.", { tone: "error" });
  }
}

/** Everyone the account looks after, and anything asked for about them. */
export function FamilyView({
  family,
  reload,
}: {
  family: FamilyDto | null | undefined;
  reload: () => void;
}) {
  const [linking, setLinking] = useState(false);
  const [editing, setEditing] = useState<FamilyDto["requests"][number] | null>(null);
  const [withdrawing, setWithdrawing] = useState<FamilyDto["requests"][number] | null>(null);
  const requests = useCareRequests();
  const [ask, setAsk] = useState<OpenRequest | null>(null);
  if (!family) return <Skeleton className="h-64" />;
  if (!family.main)
    return (
      <Empty>Your care is managed from a family account, so family members are added there.</Empty>
    );
  // A link nobody asked for has nothing for the person to follow.
  const links = family.requests.filter((r) => r.mrn);
  return (
    <div className="space-y-5">
      <FlowHeader
        title="My family"
        sub="Everyone whose care you manage."
        actions={
          <>
            <Button onClick={() => setLinking(true)}>Link an existing patient</Button>
            <Button variant="primary" onClick={() => setAsk({ kind: "family" })}>
              <UserPlus className="size-4" aria-hidden="true" />
              Add a family member
            </Button>
          </>
        }
      />
      <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {family.patients.map((x) => (
          <PersonCard key={x.clientId} x={x} />
        ))}
      </ul>

      <section aria-labelledby="family-requests" className="pt-2">
        <h2 id="family-requests" className="mb-3 text-section font-semibold text-ink-900">
          Requests to add someone
        </h2>
        <MyRequests requests={requests} only="family" onOpen={setAsk} />
      </section>

      {links.length > 0 && (
        <ListPanel title="Requests to link a patient">
          <ul className="divide-y divide-border">
            {links.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                <span className="min-w-48 flex-1">
                  <b className="block text-body text-ink-900">{r.patientName}</b>
                  <span className="block text-small text-ink-500">
                    {r.relationship} · asked {relativeTime(r.requestedAt)}
                  </span>
                  {r.reason && <span className="block text-small text-ink-700">{r.reason}</span>}
                </span>
                {r.status === "Pending" && (
                  <>
                    <Button size="sm" onClick={() => setEditing(r)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setWithdrawing(r)}>
                      Withdraw
                    </Button>
                  </>
                )}
                <Tag
                  tone={
                    r.status === "Pending" ? "watch" : r.status === "Approved" ? "healthy" : "over"
                  }
                >
                  {r.status === "Pending"
                    ? "Being checked"
                    : r.status === "Revoked"
                      ? "Removed"
                      : r.status}
                </Tag>
              </li>
            ))}
          </ul>
        </ListPanel>
      )}

      {ask && (
        <RequestSheet
          ask={ask}
          onClose={() => setAsk(null)}
          onSent={() => {
            setAsk(null);
            requests.reload();
          }}
        />
      )}
      {linking && <LinkSheet onClose={() => setLinking(false)} onSent={reload} />}
      {editing && (
        <EditRequestSheet
          request={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {withdrawing && (
        <ConfirmDialog
          title="Withdraw this request?"
          confirmLabel="Withdraw"
          danger
          onClose={() => setWithdrawing(null)}
          onConfirm={async () => {
            try {
              const r = await api<{ message: string }>(`/api/me/patients/${withdrawing.id}`, {
                method: "DELETE",
              });
              toast(r.message, { tone: "success" });
              reload();
            } catch (err) {
              toast(err instanceof ApiError ? err.message : "Couldn't withdraw the request.", {
                tone: "error",
              });
            } finally {
              setWithdrawing(null);
            }
          }}
        >
          Medisense will stop checking your request to link {withdrawing.patientName}. You can send
          a new one at any time.
        </ConfirmDialog>
      )}
    </div>
  );
}

function PersonCard({ x }: { x: FamilyPatientDto }) {
  const self = x.relationship === "Self";
  return (
    <li className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
      <div className="flex items-center gap-3.5">
        <Avatar name={x.name} size={56} kind="patient" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-section font-semibold text-ink-900">{x.name}</h2>
          <p className="text-small text-ink-500">{self ? "You" : x.relationship}</p>
          <p className="font-mono text-caption text-ink-500">{x.mrn}</p>
        </div>
        {x.active && <Tag tone="healthy">Open now</Tag>}
      </div>
      <div className="flex items-center gap-3 rounded-control bg-page px-3.5 py-3">
        <CalendarDays className="size-4.5 flex-none text-accent" aria-hidden="true" />
        {x.nextVisit ? (
          <span className="min-w-0">
            <b className="block text-body text-ink-900">{slotLabel(x.nextVisit.start)}</b>
            <span className="block truncate text-small text-ink-500">
              {[x.nextVisit.discipline, x.nextVisit.therapistName].filter(Boolean).join(" · ")}
            </span>
          </span>
        ) : (
          <span className="text-body text-ink-700">No visit booked</span>
        )}
      </div>
      {x.scope && x.scope.length < accessScopes.length && (
        <p className="text-small text-ink-700">You can see: {x.scope.map(scopeLabel).join(", ")}</p>
      )}
      {!x.active && (
        <Button
          variant="primary"
          className="mt-auto"
          onClick={() => void switchTo(self ? null : x.clientId, "/patient/home")}
        >
          {self ? "Open my care" : `Open ${x.name.split(" ")[0]}'s care`}
        </Button>
      )}
    </li>
  );
}

/** Ask to see someone who is already a patient. Staff check it before anything is shared. */
function LinkSheet({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const [form, setForm] = useState({
    patientName: "",
    mrn: "",
    dob: "",
    relationship: "Parent or guardian" as (typeof linkRelationships)[number],
    note: "",
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm({ ...form, [k]: v });
  return (
    <Sheet
      title="Link an existing patient"
      description="Staff check the record and your authority before anything is shared. They can remove access at any time."
      onClose={onClose}
      size="sm"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const r = await api<{ message: string }>("/api/me/patients", { body: form });
            toast(r.message, { tone: "success" });
            onSent();
            onClose();
          } catch (err) {
            toast(err instanceof ApiError ? err.message : "Couldn't send the request.", {
              tone: "error",
            });
            setBusy(false);
          }
        }}
      >
        <LinkFields form={form} set={set} />
        <Button type="submit" variant="primary" loading={busy}>
          Send request
        </Button>
      </form>
    </Sheet>
  );
}

type LinkForm = {
  patientName: string;
  mrn: string;
  dob: string;
  relationship: (typeof linkRelationships)[number];
  note: string;
};

function LinkFields({
  form,
  set,
}: {
  form: LinkForm;
  set: <K extends keyof LinkForm>(k: K, v: LinkForm[K]) => void;
}) {
  return (
    <>
      <TextField
        label="Patient's full name"
        required
        value={form.patientName}
        onChange={(v) => set("patientName", v)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Patient's MRN"
          required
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
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-caption font-semibold text-ink-700">Your relationship</span>
        <Segmented
          label="Your relationship"
          value={form.relationship}
          onChange={(v) => set("relationship", v)}
          options={linkRelationships.map((r) => ({ id: r, label: r }))}
        />
      </div>
      <TextArea
        label="Anything we should know"
        rows={3}
        assist={false}
        value={form.note}
        onChange={(v) => set("note", v)}
      />
    </>
  );
}

/** Correct a pending link request: a mistyped MRN or date of birth, say. */
function EditRequestSheet({
  request,
  onClose,
  onSaved,
}: {
  request: FamilyDto["requests"][number];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    patientName: request.patientName,
    mrn: request.mrn,
    dob: request.dob,
    relationship: request.relationship as (typeof linkRelationships)[number],
    note: request.note,
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm({ ...form, [k]: v });
  return (
    <Sheet
      title="Edit your request"
      description="Correct the details. Medisense checks the request again with the new details."
      onClose={onClose}
      size="sm"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const r = await api<{ message: string }>(`/api/me/patients/${request.id}`, {
              method: "PATCH",
              body: form,
            });
            toast(r.message, { tone: "success" });
            onSaved();
          } catch (err) {
            toast(err instanceof ApiError ? err.message : "Couldn't update the request.", {
              tone: "error",
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <LinkFields form={form} set={set} />
        <Button type="submit" variant="primary" loading={busy}>
          Save changes
        </Button>
      </form>
    </Sheet>
  );
}
