"use client";

import { UserPlus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { FlowHeader } from "@/features/admin-flow/ui";
import { NeedTherapistStrip } from "@/features/admin-flow/need-therapist";
import { useSession } from "@/lib/live/client";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { LiveBadge } from "./bits";
import { CareBoard } from "./care-board";

/** Everyone who has been approved. People on their way in are on Intake. */
export function PatientsHub() {
  const { user } = useSession();
  const canIntake = canOpenPage(
    "/care/intake",
    user?.role === "admin" ? pageAccessFor(user) : null,
  );
  return (
    <>
      <FlowHeader
        title="Patients"
        sub="Everyone who has been approved, with their therapist and what comes next."
        actions={
          <>
            <LiveBadge />
            {canIntake && (
              <ButtonLink variant="primary" href="/care/intake?who=new">
                <UserPlus className="size-4" aria-hidden="true" />
                Add patient
              </ButtonLink>
            )}
          </>
        }
      />
      {canIntake && <NeedTherapistStrip />}
      <CareBoard />
    </>
  );
}
