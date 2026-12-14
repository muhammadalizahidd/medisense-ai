"use client";

import { PageHeader } from "@/components/ui/page";
import { TabPanel, Tabs, useTab } from "@/components/ui/tabs";
import { LiveBadge } from "./bits";
import { AssessQueue } from "./assess-queue";
import { ClinicalWork } from "./clinical-work";
import { PlanList } from "./plan-list";
import { RecordList } from "./record-list";

// A therapist's progress and reports stay their own page: it is a full report with its own tabs.
const therapistTabs = [
  { id: "records", label: "Clinical records" },
  { id: "assessments", label: "Assessments" },
  { id: "plans", label: "Treatment plans" },
] as const;

/**
 * The clinical side of every patient in one place: their record, the assessments that start care
 * and the treatment plans that follow, plus progress and reports for the office.
 */
export function ClinicalHub({ area = "care" }: { area?: "care" | "therapist" }) {
  return area === "therapist" ? <TherapistClinical /> : <OfficeClinical />;
}

/** The office's clinical page is Clinical work: assessments, sessions and follow-ups. */
function OfficeClinical() {
  return <ClinicalWork />;
}

function TherapistClinical() {
  const [tab, setTab] = useTab(therapistTabs);
  return (
    <>
      <PageHeader
        eyebrow="Live care"
        title="Clinical work"
        description="Your patients' records, assessments and treatment plans in one place"
        actions={<LiveBadge />}
      />
      <Tabs label="Clinical work" tabs={therapistTabs} value={tab} onChange={setTab} />
      <TabPanel id="records" value={tab}>
        <RecordList base="/therapist/records" embedded />
      </TabPanel>
      <TabPanel id="assessments" value={tab}>
        <AssessQueue base="/therapist/assessments" embedded />
      </TabPanel>
      <TabPanel id="plans" value={tab}>
        <PlanList base="/therapist/plans" embedded />
      </TabPanel>
    </>
  );
}
