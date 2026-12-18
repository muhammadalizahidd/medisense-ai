"use client";

import { Download, FileText, Info, Lock, Mail, Paperclip, PenLine, Upload } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import type { AssessRow } from "@/lib/live/assess";
import type { PatientSummaryDto } from "@/lib/live/patient-summary";
import { planHref, type PlanRow } from "@/lib/live/tplan";
import type { ClientDetailDto } from "@/lib/live/types";
import { Chip } from "../../unified/bits";
import { weekDay } from "../therapy-bits";
import { Box, consentShort, isMine, shortTherapy } from "./shared";

type Tone = "neutral" | "healthy" | "watch" | "over" | "available";

type Doc = {
  id: string;
  type: "PDF" | "DOC" | "FORM" | "IMG";
  title: string;
  meta: string;
  state: string;
  tone: Tone;
  /** Empty for something that does not exist yet. */
  href: string;
  /** The signed PDF, offered beside the row when the row itself opens the workspace. */
  pdf?: string;
  /** Empty when it belongs to the patient rather than one therapy. */
  discipline: string;
};

const badge = {
  PDF: "bg-over-bg text-over",
  DOC: "bg-available-bg text-available",
  FORM: "bg-accent-tint text-accent",
  IMG: "bg-sunken text-ink-700",
};

const fileType = (name: string): Doc["type"] =>
  /\.docx?$/i.test(name) ? "DOC" : /\.(png|jpe?g)$/i.test(name) ? "IMG" : "PDF";

function Folder({ title, icon, docs }: { title: string; icon: ReactNode; docs: Doc[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? docs : docs.slice(0, 4);
  const row = "flex items-center gap-3 py-2.5 text-small";
  return (
    <Box
      title={title}
      icon={icon}
      note={docs.length}
      aside={
        docs.length > 4 ? (
          <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>
            {all ? "Show fewer" : "View all"}
          </Button>
        ) : undefined
      }
    >
      {docs.length === 0 ? (
        <p className="text-small text-ink-500">Nothing here yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((d) => {
            const body = (
              <>
                <span
                  className={cn(
                    "flex h-8 w-11 flex-none items-center justify-center rounded-tag text-caption font-bold",
                    badge[d.type],
                  )}
                >
                  {d.type}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body text-ink-900">{d.title}</span>
                  <span className="block truncate text-caption text-ink-500">{d.meta}</span>
                </span>
                <Chip tone={d.tone}>{d.state}</Chip>
              </>
            );
            return (
              <li key={d.id} className="flex items-center gap-1">
                {d.href ? (
                  <a
                    href={d.href}
                    target={d.href.startsWith("/api/") ? "_blank" : undefined}
                    rel="noopener"
                    className={cn(row, "min-w-0 flex-1 hover:bg-sunken")}
                  >
                    {body}
                  </a>
                ) : (
                  <div className={cn(row, "min-w-0 flex-1")}>{body}</div>
                )}
                {d.pdf && (
                  <a
                    href={d.pdf}
                    target="_blank"
                    rel="noopener"
                    aria-label={`Download ${d.title} as PDF`}
                    className="flex size-9 flex-none items-center justify-center rounded-control text-ink-500 hover:bg-sunken hover:text-ink-900"
                  >
                    <Download className="size-4" aria-hidden="true" />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Box>
  );
}

export function TherapistDocuments({
  p,
  summary,
  me,
  assessments,
  plans,
  onUpload,
}: {
  p: ClientDetailDto;
  summary: PatientSummaryDto | undefined;
  me: string | undefined;
  assessments: AssessRow[];
  plans: PlanRow[];
  onUpload: () => void;
}) {
  const own = p.needs.find((n) => isMine(n.therapistName, me))?.discipline ?? "all";
  const [therapy, setTherapy] = useState<string | null>(null);
  const chosen = therapy ?? "all";
  const short = own === "all" ? "" : `${shortTherapy(own)} `;
  const viewOnly = (clinician: string) => (clinician === me ? "" : " · view only");

  const myPlanDue = plans.some((x) => x.reviewOverdue && x.clinician === me);
  const reports: Doc[] = [
    ...plans.flatMap((x) =>
      x.id
        ? [
            {
              id: x.id,
              type: "PDF" as const,
              title: `Treatment plan · ${x.ref} v${x.version}`,
              meta: `${shortTherapy(x.discipline)} · ${x.clinician}${viewOnly(x.clinician)}`,
              state: x.state,
              tone: (x.state === "Active" ? "healthy" : "neutral") as Tone,
              href: planHref(x),
              discipline: x.discipline,
            },
          ]
        : [],
    ),
    ...assessments
      .filter((a) => a.status !== "Cancelled" && (a.signedAt || a.status === "Pending Signature"))
      .map((a) => ({
        id: a.id,
        type: "PDF" as const,
        title: `${a.purpose} report · ${a.ref}`,
        meta: `${shortTherapy(a.discipline)} · ${a.clinician} · ${weekDay(a.signedAt ?? a.updatedAt)}${viewOnly(a.clinician)}`,
        state: a.signedAt ? "Signed" : "To sign",
        tone: (a.signedAt ? "healthy" : "watch") as Tone,
        // The report is read in the OT workspace; the signed PDF is a download beside it.
        href: `/therapist/assessments/${a.id}?tab=report`,
        pdf: a.signedAt ? `/api/care/assessments/${a.id}/pdf` : undefined,
        discipline: a.discipline,
      })),
    ...(myPlanDue && p.funding === "NDIS"
      ? [
          {
            id: "progress-report",
            type: "PDF" as const,
            title: "NDIS progress report",
            meta: `${short}· after the plan review`,
            state: "Waiting",
            tone: "neutral" as Tone,
            href: "",
            discipline: own,
          },
        ]
      : []),
  ];

  // Funding papers are the office's.
  const files = p.documents.filter(
    (d) => d.kind !== "NDIS plan" && !/agreement|funding/i.test(d.name),
  );
  const upload = (d: (typeof files)[number]): Doc => ({
    id: d.id,
    type: fileType(d.name),
    title: d.name,
    meta: `Uploaded by ${d.uploadedBy} · ${weekDay(d.at)}`,
    state: d.status === "Accepted" ? "Accepted" : "Received",
    tone: d.status === "Accepted" ? "healthy" : "neutral",
    href: `/api/documents/${d.id}`,
    discipline: "",
  });
  const letters: Doc[] = [
    ...(summary?.referrals ?? []).map((r) => ({
      id: r.id,
      type: "DOC" as const,
      title: `Referral · ${r.reference}`,
      meta: `${r.from} · ${weekDay(r.createdAt)}`,
      state: r.status,
      tone: (r.status === "Accepted" ? "healthy" : "watch") as Tone,
      href: "",
      discipline: "",
    })),
    ...files.filter((d) => d.kind === "Referral letter").map(upload),
  ];
  const consents: Doc[] = (summary?.consents ?? [])
    .filter((c) => c.state !== "Not asked")
    .map((c) => ({
      id: c.key,
      type: "FORM" as const,
      title: consentShort[c.key] ?? c.label,
      meta: [c.respondent, c.at ? weekDay(c.at) : ""].filter(Boolean).join(" · ") || "Recorded",
      state: c.state === "Given" ? "Signed" : c.state,
      tone: (c.state === "Given" ? "healthy" : "over") as Tone,
      href: "",
      discipline: "",
    }));
  const uploads: Doc[] = [
    ...files.filter((d) => d.kind === "Report").map(upload),
    ...files.filter((d) => d.kind === "Other").map(upload),
  ];
  const keep = (docs: Doc[]) =>
    docs.filter((d) => chosen === "all" || !d.discipline || d.discipline === chosen);

  const todo = [
    myPlanDue && p.funding === "NDIS" ? "NDIS progress report starts after the plan review" : "",
    ...assessments
      .filter((a) => a.status === "Pending Signature" && !a.signedAt && a.clinician === me)
      .map((a) => `${a.ref} report to sign`),
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-3">
      <div
        role="note"
        className="flex flex-wrap items-center gap-3 rounded-card border border-watch-dot bg-watch-bg px-5 py-3 text-small text-ink-900"
      >
        <Info className="size-4 flex-none text-watch" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <b>Your {short}documents:</b> {todo.join(" · ") || "nothing is waiting on you"}
        </span>
        <div className="w-56">
          <Select aria-label="Therapy" value={chosen} onChange={(e) => setTherapy(e.target.value)}>
            <option value="all">Therapy: all</option>
            {p.needs.map((n) => (
              <option key={n.id} value={n.discipline}>
                Therapy: {shortTherapy(n.discipline)}
              </option>
            ))}
          </Select>
        </div>
        <Button variant="primary" onClick={onUpload}>
          <Upload className="size-4" aria-hidden="true" /> Upload
        </Button>
      </div>
      <div className="grid items-stretch gap-3 lg:grid-cols-2">
        <Folder title="Reports" icon={<FileText className="size-4" />} docs={keep(reports)} />
        <Folder
          title="Referrals & letters"
          icon={<Mail className="size-4" />}
          docs={keep(letters)}
        />
        <Folder title="Consent forms" icon={<PenLine className="size-4" />} docs={keep(consents)} />
        <Folder
          title="Home programs & uploads"
          icon={<Paperclip className="size-4" />}
          docs={keep(uploads)}
        />
      </div>
      <p className="flex items-center gap-2 text-caption text-ink-500">
        <Lock className="size-3.5" aria-hidden="true" />
        Funding documents are admin only · other therapies’ documents are view only ·{" "}
        <Link href="/therapist/records" className="font-semibold text-accent">
          Open records
        </Link>
      </p>
    </div>
  );
}
