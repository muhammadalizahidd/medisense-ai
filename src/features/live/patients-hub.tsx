"use client";

import { Copy, ExternalLink, Plus, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { PendingIntakeDto } from "@/lib/live/intake";
import { PageHeader } from "@/components/ui/page";
import { TabPanel, Tabs, useTab } from "@/components/ui/tabs";
import { useResource, useSession } from "@/lib/live/client";
import type { ReferralSummaryDto } from "@/lib/live/types";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { LiveBadge } from "./bits";
import { CareBoard } from "./care-board";
import { PatientRequests } from "./patient-requests";
import { ReferralQueue } from "./referral-queue";
import { PendingIntake } from "./intake/pending-intake";
import type { ReferralInput } from "@/lib/live/referral";
import { AiChip } from "@/components/ai/provenance";
import { FILL_KEY } from "./ai-referral";
import { BookVisitPanel } from "./quick-book";
import { useIntakeQuery, type AddKind } from "./intake/use-intake-query";

const allTabs = [
  { id: "patients", label: "All Patients" },
  { id: "referrals", label: "Referrals" },
  { id: "intake", label: "Pending intake" },
  { id: "requests", label: "Patient requests" },
] as const;

type TabId = (typeof allTabs)[number]["id"];

/** The referral the AI reader left for the form. Read without removing, so a repeat render keeps it. */
function readFill(): ReferralInput | null {
  try {
    const raw = window.sessionStorage.getItem(FILL_KEY);
    return raw ? (JSON.parse(raw) as ReferralInput) : null;
  } catch {
    return null;
  }
}

function clearFill() {
  try {
    window.sessionStorage.removeItem(FILL_KEY);
  } catch {
    // Nothing to clear when storage is blocked.
  }
}

/**
 * One place for a patient's whole journey in the office: the referral that brings them in, the
 * patient waiting for and then seeing a therapist, and the corrections they ask for in their app.
 * Each tab shows only to people whose role opens it.
 */
export function PatientsHub() {
  const { user } = useSession();
  const access = user?.role === "admin" ? pageAccessFor(user) : null;
  const canReferrals = canOpenPage("/care/referrals", access);
  const canRequests = canOpenPage("/care/patient-requests", access);
  const canBook = canOpenPage("/care/schedule", access);
  const canIntake = canReferrals || canBook;
  const query = useIntakeQuery();
  const [adding, setAdding] = useState<AddKind | null>(null);
  const [fill, setFill] = useState<ReferralInput | null>(null);
  // A link such as /care?add=referral opens the same modal as the buttons below.
  const wanted = query.add;
  const fromAi = query.fromAi;
  // Opened on the next tick so the modal only ever renders in the browser, never on the server.
  useEffect(() => {
    if (!wanted) return undefined;
    const timer = setTimeout(() => {
      setAdding(wanted);
      setFill(fromAi ? readFill() : null);
    }, 0);
    return () => clearTimeout(timer);
  }, [wanted, fromAi]);
  const closeAdd = () => {
    clearFill();
    setAdding(null);
    setFill(null);
    if (query.add) query.clear();
  };
  const intake = useResource<{ patients: PendingIntakeDto[] }>(
    canIntake ? "/api/care/patients/intake" : null,
    (e) => e.type === "care",
  );
  const pendingIntake = intake.data?.patients.length ?? 0;

  const referrals = useResource<{ referrals: ReferralSummaryDto[] }>(
    canReferrals ? "/api/care/referrals" : null,
    (e) => e.type === "care",
  );
  const requests = useResource<{ requests: { status: string }[] }>(
    canRequests ? "/api/care/patient-requests" : null,
    (e) => e.type === "care",
  );
  const newReferrals = (referrals.data?.referrals ?? []).filter(
    (r) => r.status === "Submitted" || r.status === "Under Admin Review",
  ).length;
  const waitingRequests = (requests.data?.requests ?? []).filter(
    (r) => r.status === "Pending",
  ).length;

  const tabs = allTabs
    .filter((t) =>
      t.id === "referrals"
        ? canReferrals
        : t.id === "requests"
          ? canRequests
          : t.id === "intake"
            ? canIntake
            : true,
    )
    .map((t) =>
      t.id === "referrals"
        ? { ...t, count: newReferrals, alert: newReferrals > 0 }
        : t.id === "intake"
          ? { ...t, count: pendingIntake }
          : t.id === "requests"
            ? { ...t, count: waitingRequests, alert: waitingRequests > 0 }
            : t,
    );
  const [chosen, setTab] = useTab<TabId>(allTabs);
  // A tab named in the address but closed to this person falls back to Patients.
  const tab: TabId = tabs.some((t) => t.id === chosen) ? chosen : "patients";
  const [copied, setCopied] = useState(false);

  return (
    <>
      <PageHeader
        eyebrow="Live care"
        title="Patients"
        description="Every patient from referral to active care, and the changes they ask for in their app"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LiveBadge />
            {tab === "referrals" && canReferrals && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(`${window.location.origin}/refer`);
                    setCopied(true);
                  }}
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-control border border-border-strong bg-surface px-3 text-small font-semibold text-ink-900 hover:bg-canvas"
                >
                  <Copy className="size-3.5" aria-hidden="true" />
                  {copied ? "Link copied" : "Copy public form link"}
                </button>
                <ButtonLink href="/refer" target="_blank">
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  Public form
                </ButtonLink>
              </>
            )}
            {canReferrals && canBook && (
              <Button variant="secondary" onClick={() => setAdding("referral")}>
                <Plus className="size-4" aria-hidden="true" />
                Enter a referral
              </Button>
            )}
            {canBook && (
              <Button variant="primary" onClick={() => setAdding("patient")}>
                <UserPlus className="size-4" aria-hidden="true" />
                Add patient
              </Button>
            )}
          </div>
        }
      />
      {tabs.length > 1 && <Tabs label="Patients" tabs={tabs} value={tab} onChange={setTab} />}
      <TabPanel id="patients" value={tab}>
        <CareBoard embedded />
      </TabPanel>
      {canReferrals && (
        <TabPanel id="referrals" value={tab}>
          <ReferralQueue embedded />
        </TabPanel>
      )}
      {canRequests && (
        <TabPanel id="requests" value={tab}>
          <PatientRequests embedded />
        </TabPanel>
      )}
      {canIntake && (
        <TabPanel id="intake" value={tab}>
          <PendingIntake />
        </TabPanel>
      )}
      {adding !== null && (
        <Sheet
          title={adding === "referral" ? "Enter a referral" : "Add a patient"}
          description={
            fill ? (
              <span className="inline-flex flex-wrap items-center gap-2">
                <AiChip>AI draft, needs your approval</AiChip>
                Read from the referral you pasted. Check every field before you save.
              </span>
            ) : adding === "referral" ? (
              "For a referral received by phone or email. Record who sent it, then the patient's details; anything left off is saved for intake to finish."
            ) : (
              "The basics and their first visit. Switch on any other details you have; the rest is left for intake."
            )
          }
          onClose={() => {
            closeAdd();
            intake.reload();
          }}
          size="lg"
          fluid
        >
          <BookVisitPanel
            mode="add"
            {...(adding === "referral" ? { sectionsOn: ["referral" as const] } : {})}
            {...(fill ? { fill } : {})}
          />
        </Sheet>
      )}
    </>
  );
}
