"use client";

import { ClinicalPage } from "./clinical/clinical-page";
import { ClinicalWork } from "./clinical-work";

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
  return <ClinicalPage />;
}
