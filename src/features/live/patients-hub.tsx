"use client";

import { Plus, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { PendingIntakeDto } from "@/lib/live/intake";
import { PageHeader } from "@/components/ui/page";
import { TabPanel, Tabs, useTab } from "@/components/ui/tabs";
import { useResource, useSession } from "@/lib/live/client";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { LiveBadge } from "./bits";
import { CareBoard } from "./care-board";
import { PatientRequests } from "./patient-requests";
import { NeedTherapistStrip } from "@/features/admin-flow/need-therapist";
import { PendingIntake } from "./intake/pending-intake";
import type { ReferralInput } from "@/lib/live/referral";
import { AiChip } from "@/components/ai/provenance";
import { FILL_KEY } from "./ai-referral";
import { BookVisitPanel } from "./quick-book";
import { useIntakeQuery, type AddKind } from "./intake/use-intake-query";

const allTabs = [
  { id: "patients", label: "All Patients" },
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
  const router = useRouter();
  const query = useIntakeQuery();
  const [adding, setAdding] = useState<AddKind | null>(null);
  const [fill, setFill] = useState<ReferralInput | null>(null);
  // A link such as /care?add=referral opens the same modal as the buttons below.
  const wanted = query.add;
  const fromAi = query.fromAi;
  // Opened on the next tick so the modal only ever renders in the browser, never on the server.
  useEffect(() => {
    if (!wanted) return undefined;
    if (wanted === "patient" && canReferrals) {
      router.replace("/care/referrals/new?patient=1");
      return undefined;
    }
    const timer = setTimeout(() => {
      setAdding(wanted);
      setFill(fromAi ? readFill() : null);
    }, 0);
    return () => clearTimeout(timer);
  }, [wanted, fromAi, canReferrals, router]);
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

  const requests = useResource<{ requests: { status: string }[] }>(
    canRequests ? "/api/care/patient-requests" : null,
    (e) => e.type === "care",
  );
  const waitingRequests = (requests.data?.requests ?? []).filter(
    (r) => r.status === "Pending",
  ).length;

  const tabs = allTabs
    .filter((t) => (t.id === "requests" ? canRequests : t.id === "intake" ? canIntake : true))
    .map((t) =>
      t.id === "intake"
        ? { ...t, count: pendingIntake }
        : t.id === "requests"
          ? { ...t, count: waitingRequests, alert: waitingRequests > 0 }
          : t,
    );
  const [chosen, setTab] = useTab<TabId>(allTabs);
  // A tab named in the address but closed to this person falls back to Patients.
  const tab: TabId = tabs.some((t) => t.id === chosen) ? chosen : "patients";

  return (
    <>
      <PageHeader
        eyebrow="Live care"
        title="Patients"
        description="Every patient from referral to active care, and the changes they ask for in their app"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LiveBadge />
            {canReferrals && (
              <ButtonLink variant="secondary" href="/care/referrals/new">
                <Plus className="size-4" aria-hidden="true" />
                Add referral
              </ButtonLink>
            )}
            {canReferrals && (
              <ButtonLink variant="primary" href="/care/referrals/new?patient=1">
                <UserPlus className="size-4" aria-hidden="true" />
                Add patient
              </ButtonLink>
            )}
          </div>
        }
      />
      {canReferrals && <NeedTherapistStrip />}
      {tabs.length > 1 && <Tabs label="Patients" tabs={tabs} value={tab} onChange={setTab} />}
      <TabPanel id="patients" value={tab}>
        <CareBoard embedded />
      </TabPanel>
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
          title={adding === "referral" ? "Add a referral" : "Add a patient"}
          description={
            fill ? (
              <span className="inline-flex flex-wrap items-center gap-2">
                <AiChip>AI draft, needs your approval</AiChip>
                Read from the referral you pasted. Check every field before you save.
              </span>
            ) : adding === "referral" ? (
              "For a referral received by phone or email. Who referred them, the patient and what they need. Booking a visit is optional."
            ) : (
              "The patient and what they need. Booking a visit is optional; anything not asked here is left for intake."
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
