"use client";

import { ShieldAlert } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { RuleMark, Signature } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { api, useResource, useSession } from "@/lib/live/client";
import type { IntakeSettingsDto } from "@/lib/live/intake";
import { clinicalReviewRules, type ClinicalReview } from "@/lib/live/referral-intake";
import { relativeTime } from "@/lib/live/time";
import type { ClientDetailDto } from "@/lib/live/types";
import { Panel } from "../bits";
import { Choice, TextArea } from "../form-bits";

/**
 * The clinical review of a risk reported when a patient was added directly. Until a Clinical Lead
 * accepts it with a plan and a precaution, no visit is booked and no therapist is allotted.
 */
export function ClinicalReviewPanel(props: {
  client: Pick<ClientDetailDto, "id" | "clinicalReview">;
  onChanged: () => void;
}) {
  const params = useSearchParams();
  const box = useRef<HTMLDivElement>(null);
  const wanted = params.get("intake") === "review";
  // The notification to a Clinical Lead links here with ?intake=review.
  useEffect(() => {
    if (wanted && props.client.clinicalReview) {
      box.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }, [wanted, props.client.clinicalReview]);
  return (
    <div ref={box} id="clinical-review" className="scroll-mt-20 empty:hidden">
      <ReviewBody {...props} />
    </div>
  );
}

function ReviewBody({
  client,
  onChanged,
}: {
  client: Pick<ClientDetailDto, "id" | "clinicalReview">;
  onChanged: () => void;
}) {
  const review = client.clinicalReview;
  const rules = useResource<IntakeSettingsDto>(
    review?.state === "pending" ? "/api/care/intake/settings" : null,
  );
  const session = useSession();
  const [form, setForm] = useState<ClinicalReview>({
    decision: "Accepted",
    notes: review?.notes ?? "",
    riskAction: review?.riskAction ?? "",
    precaution: review?.precaution ?? "",
  });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  if (!review) return null;

  if (review.state === "complete") {
    return (
      <Panel title="Clinical review">
        <div className="flex flex-col gap-2 text-small text-ink-700">
          <p>
            <strong>{review.decision}</strong>. {review.notes}
          </p>
          {review.precaution && (
            <p className="flex gap-2 rounded-control bg-over-bg px-3 py-2 text-ink-900">
              <ShieldAlert className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />
              {review.precaution}
            </p>
          )}
          {review.byName && review.at && (
            <Signature
              name={review.byName}
              role="Clinical review"
              when={relativeTime(review.at)}
              label="Reviewed"
            />
          )}
        </div>
      </Panel>
    );
  }

  const issues = clinicalReviewRules(form, true);
  const at = (field: string) =>
    tried ? issues.find((i) => i.path.at(-1) === field)?.message : undefined;
  const canReview = rules.data?.canChange ?? false;

  async function save() {
    setTried(true);
    setFail(null);
    if (issues.length) return;
    setBusy(true);
    try {
      await api(`/api/care/patients/${client.id}/clinical-review`, { body: form });
      toast("Clinical review recorded", { tone: "success", detail: form.decision });
      onChanged();
    } catch (e) {
      setFail(e instanceof Error ? e.message : "That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Clinical review" action={<RuleMark />}>
      <div className="flex flex-col gap-4">
        <p className="flex gap-2 text-small text-ink-700">
          <ShieldAlert className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />A risk was
          reported when this patient was added. No visit can be booked and no therapist allotted
          until a Clinical Lead records how it will be managed.
        </p>
        {review.decision && (
          <p className="rounded-control border border-border bg-canvas px-3 py-2 text-small">
            Last decision: <strong>{review.decision}</strong>
            {review.byName ? ` by ${review.byName}` : ""}. {review.notes}
          </p>
        )}
        {!canReview ? (
          <p className="rounded-control border border-border bg-canvas px-4 py-3 text-small">
            Waiting for a Clinical Lead. Only someone with clinical triage permission can make this
            decision.
          </p>
        ) : (
          <>
            <Choice
              label="Decision"
              options={["Accepted", "More information", "Waitlisted", "Declined"] as const}
              value={form.decision}
              onChange={(decision) => setForm((f) => ({ ...f, decision }))}
            />
            <TextArea
              label="Clinical review notes"
              required
              rows={3}
              value={form.notes}
              onChange={(notes) => setForm((f) => ({ ...f, notes }))}
              error={at("notes")}
            />
            {form.decision === "Accepted" && (
              <>
                <TextArea
                  label="How the risk will be managed"
                  required
                  rows={3}
                  value={form.riskAction}
                  onChange={(riskAction) => setForm((f) => ({ ...f, riskAction }))}
                  error={at("riskAction")}
                />
                <TextArea
                  label="Precaution every therapist sees before visiting"
                  required
                  rows={2}
                  maxLength={1000}
                  value={form.precaution}
                  onChange={(precaution) => setForm((f) => ({ ...f, precaution }))}
                  error={at("precaution")}
                />
              </>
            )}
            <Signature
              name={session.user?.name ?? "You"}
              role="Clinical review"
              when="On save"
              label="Decision by"
            />
            {fail && (
              <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
                {fail}
              </p>
            )}
            <div>
              <Button variant="primary" loading={busy} onClick={() => void save()}>
                Record decision
              </Button>
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}
