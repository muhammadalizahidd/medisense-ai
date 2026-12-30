"use client";

import { useMemo } from "react";
import type { AssessRow } from "@/lib/live/assess";
import { useNow, useResource } from "@/lib/live/client";
import { clinicalRows } from "@/lib/live/clinical-records";
import type { PlanRow } from "@/lib/live/tplan";
import type { LiveEvent } from "@/lib/live/types";

const onCare = (e: LiveEvent) => e.type === "care";

/** Every treatment plan and assessment, as the rows the Records page shows. Off reads nothing. */
export function usePlansAndAssessments(on = true) {
  const plans = useResource<{ rows: PlanRow[] }>(on ? "/api/care/plans" : null, onCare);
  const assessments = useResource<{ rows: AssessRow[] }>(
    on ? "/api/care/assessments" : null,
    onCare,
  );
  const now = useNow();
  const lists = useMemo(
    () =>
      now && plans.data && assessments.data
        ? clinicalRows(
            {
              plans: plans.data.rows,
              assessments: assessments.data.rows,
              sessions: [],
              episodes: [],
              reports: [],
            },
            now,
          )
        : null,
    [plans.data, assessments.data, now],
  );
  return {
    lists,
    error: lists ? null : (plans.error ?? assessments.error),
    retry: () => {
      plans.reload();
      assessments.reload();
    },
  };
}
