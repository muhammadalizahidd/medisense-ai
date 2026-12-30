"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/sheet";
import {
  australianStates,
  fundingStreams,
  planTypes,
  yesNoUnknown,
  yesNoUnsure,
} from "@/lib/live/catalogue";
import type { ClinicalInput, FundingInput } from "@/lib/live/form-schemas";
import { Choice, DateField, FormGroup, TextArea, TextField, Tick } from "./form-bits";

/*
 * Inputs for the parts of a patient's details that more than one form records: the referral
 * form and the add-patient booking form. Each takes its values and a setter keyed by field name,
 * so the parent form keeps its own state shape and error paths.
 */

type FieldProps<T> = {
  value: T;
  set: (key: string, value: unknown) => void;
  err: (key: string) => string | undefined;
};

/** "Tue, 10 Nov 2026": the year matters, because a lapsed plan may be years old. */
export const longDate = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));

const yesNo = ["Yes", "No"] as const;

type AddressValue = { street: string; suburb: string; state: string; postcode: string };

/** Street, suburb, state and postcode, laid out for a two-column form group. */
export function AddressFields({ value, set, err }: FieldProps<AddressValue>) {
  return (
    <>
      <div className="md:col-span-2">
        <TextField
          label="Street address"
          required
          value={value.street}
          onChange={(v) => set("street", v)}
          error={err("street")}
          autoComplete="street-address"
        />
      </div>
      <TextField
        label="Suburb"
        required
        value={value.suburb}
        onChange={(v) => set("suburb", v)}
        error={err("suburb")}
      />
      <div className="grid grid-cols-2 gap-4">
        <Field label="State">
          <Select value={value.state} onChange={(e) => set("state", e.target.value)}>
            {australianStates.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <TextField
          label="Postcode"
          required
          value={value.postcode}
          onChange={(v) => set("postcode", v)}
          error={err("postcode")}
        />
      </div>
    </>
  );
}

/** The funding source and, for NDIS, the plan details intake needs for invoicing. */
export function FundingFields({
  value,
  set,
  err,
  clearError,
  planEnded,
  strict = false,
}: FieldProps<FundingInput> & {
  clearError: (key: string) => void;
  planEnded: boolean;
  /** The referral form's own rules: plan manager details needed, and yes or no only. */
  strict?: boolean;
}) {
  const ndis = value.source === "NDIS";
  return (
    <>
      <div className="md:col-span-2">
        <Choice
          label="Funding source"
          options={fundingStreams}
          value={value.source}
          onChange={(v) => set("source", v)}
        />
      </div>
      {ndis ? (
        <>
          <TextField
            label="NDIS number"
            required
            value={value.ndisNumber}
            onChange={(v) => set("ndisNumber", v)}
            error={err("ndisNumber")}
          />
          <DateField
            label="Plan end date"
            required
            value={value.planEndDate}
            onChange={(v) => {
              set("planEndDate", v);
              if (value.planRenewing) set("planRenewing", false);
            }}
            error={err("planEndDate")}
          />
          {planEnded && (
            <div className="flex flex-col gap-2 md:col-span-2">
              <p className="flex items-start gap-2 rounded-control bg-watch-bg px-3 py-2 text-small text-watch">
                <AlertTriangle className="mt-0.5 size-4 flex-none" aria-hidden="true" />
                This plan ended on {longDate(value.planEndDate)}. Visits are booked against a
                current plan.
              </p>
              <Tick
                checked={value.planRenewing ?? false}
                onChange={(v) => {
                  set("planRenewing", v);
                  if (v) clearError("planEndDate");
                }}
              >
                The plan is being renewed. Medisense will ask for the new plan before booking.
              </Tick>
            </div>
          )}
          <div className="md:col-span-2">
            <Choice
              label="Plan type"
              options={planTypes}
              value={value.planType}
              onChange={(v) => set("planType", v)}
              error={err("planType")}
            />
          </div>
          <div className="md:col-span-2">
            <Choice
              label="Does the plan have funding periods?"
              options={strict ? yesNo : yesNoUnsure}
              error={err("fundingPeriods")}
              value={value.fundingPeriods}
              onChange={(v) => {
                set("fundingPeriods", v);
                if (v === "Yes" && !value.periods.length) {
                  set("periods", [{ start: "", end: "" }]);
                }
              }}
            />
          </div>
          {value.fundingPeriods === "Yes" && (
            <div className="flex flex-col gap-3 md:col-span-2">
              <p className="text-small font-semibold">
                Funding periods <span className="font-normal text-ink-500">(from the plan)</span>
              </p>
              {value.periods.map((period, i) => (
                <div
                  key={i}
                  className="grid items-end gap-3 rounded-control border border-border p-3 md:grid-cols-[1fr_1fr_auto]"
                >
                  <DateField
                    label={`Period ${i + 1} starts`}
                    required={!strict}
                    value={period.start}
                    onChange={(v) =>
                      set(
                        "periods",
                        value.periods.map((x, j) => (j === i ? { ...x, start: v } : x)),
                      )
                    }
                    error={err(`periods.${i}.start`)}
                  />
                  <DateField
                    label="Ends"
                    required={!strict}
                    value={period.end}
                    onChange={(v) =>
                      set(
                        "periods",
                        value.periods.map((x, j) => (j === i ? { ...x, end: v } : x)),
                      )
                    }
                    error={err(`periods.${i}.end`)}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={value.periods.length === 1}
                    onClick={() =>
                      set(
                        "periods",
                        value.periods.filter((_, j) => j !== i),
                      )
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))}
              {err("periods") && (
                <p role="alert" className="text-small text-over">
                  {err("periods")}
                </p>
              )}
              <div>
                <Button
                  size="sm"
                  disabled={value.periods.length >= 12}
                  onClick={() => set("periods", [...value.periods, { start: "", end: "" }])}
                >
                  Add another period
                </Button>
              </div>
            </div>
          )}
          {value.planType === "Plan Managed" && (
            <>
              <TextField
                label="Plan manager company"
                required={strict}
                error={err("planManagerCompany")}
                value={value.planManagerCompany}
                onChange={(v) => set("planManagerCompany", v)}
              />
              <TextField
                label="Plan manager email"
                required={strict}
                type="email"
                value={value.planManagerEmail}
                onChange={(v) => set("planManagerEmail", v)}
                error={err("planManagerEmail")}
                hint="Where invoices go"
              />
            </>
          )}
        </>
      ) : (
        <div className="md:col-span-2">
          <TextArea
            label={`${value.source} details`}
            value={value.otherDetails}
            onChange={(v) => set("otherDetails", v)}
            rows={3}
            placeholder={
              value.source === "Workers Compensation"
                ? "Insurer, claim number and case manager"
                : value.source === "Aged Care"
                  ? "Home Care Package level and provider, or other program"
                  : "Who pays, and any reference number"
            }
          />
        </div>
      )}
    </>
  );
}

/** Reported diagnosis and the safety questions a visiting clinician needs answered. */
export function ClinicalFields({
  value,
  set,
  err,
  strict = false,
}: FieldProps<ClinicalInput> & {
  /** The referral form's own rules: yes or no, and details are welcome rather than required. */
  strict?: boolean;
}) {
  return (
    <>
      <FormGroup
        title="Health"
        description="As reported in the referral. A clinician confirms everything at the first visit."
      >
        <div className="md:col-span-2">
          <TextArea
            label="Accepted or primary diagnosis"
            value={value.diagnosis}
            onChange={(v) => set("diagnosis", v)}
            rows={3}
          />
        </div>
      </FormGroup>
      <FormGroup
        title="Safety"
        description={`This helps us send the right clinician and keep everyone safe.${strict ? "" : " If you're not sure, choose Unknown."}`}
      >
        <div className="md:col-span-2">
          <Choice
            label="Are there behaviours of concern?"
            options={strict ? yesNo : yesNoUnknown}
            error={err("behaviours")}
            value={value.behaviours}
            onChange={(v) => set("behaviours", v)}
          />
        </div>
        {value.behaviours === "Yes" && (
          <div className="md:col-span-2">
            <TextArea
              label="Describe the behaviours of concern"
              required={!strict}
              value={value.behavioursDetails}
              onChange={(v) => set("behavioursDetails", v)}
              error={err("behavioursDetails")}
              rows={3}
            />
          </div>
        )}
        <div className="md:col-span-2">
          <Choice
            label="Is there any known risk to a visiting therapist?"
            options={strict ? yesNo : yesNoUnknown}
            error={err("knownRisk")}
            value={value.knownRisk}
            onChange={(v) => set("knownRisk", v)}
            hint="For example, animals, people at the address, or the environment."
          />
        </div>
        {["Yes", "Unknown"].includes(value.knownRisk) && (
          <div className="md:col-span-2">
            <TextArea
              label="Describe the risk"
              required={!strict && value.knownRisk === "Yes"}
              value={value.riskDetails}
              onChange={(v) => set("riskDetails", v)}
              error={err("riskDetails")}
              rows={3}
            />
          </div>
        )}
        <div className="md:col-span-2">
          <Tick checked={value.personPresent} onChange={(v) => set("personPresent", v)}>
            A specific person must be present at visits
          </Tick>
        </div>
        {value.personPresent && (
          <div className="md:col-span-2">
            <TextField
              label="Who, their relationship and phone"
              required={!strict}
              value={value.personPresentDetails}
              onChange={(v) => set("personPresentDetails", v)}
              error={err("personPresentDetails")}
            />
          </div>
        )}
      </FormGroup>
    </>
  );
}
