import "server-only";
import { ObjectId } from "mongodb";
import {
  customQuerySchema,
  DETAIL_LIMIT,
  dimensionLabels,
  MAX_RANGE_DAYS,
  metricDefinitions,
  statusLabels,
  type CustomQuery,
  type CustomResultDto,
  type GroupDimension,
} from "@/lib/ask/contracts";
import { collections } from "../db";
import { UserFacingError } from "../http";
import { audit } from "../live";
import type { AppointmentDoc, ClientDoc, TherapistDoc, UserDoc } from "../models";
import { can } from "../permissions";
import { modeOf } from "../reports";
import { visitMix, type VisitMix } from "@/lib/live/visit-mix";

/**
 * Custom visit reports (spec §4): one reusable dataset with approved dimensions and metrics.
 * A run is saved with a result ID; the chat card, the viewer and the PDF all read that one
 * saved result, and opening it later checks permissions again. A refresh makes a new result.
 */

const PERMISSION = "reports.detail.scheduling";
const TZ = "Australia/Brisbane";
const OFFSET = "+10:00";
const DAY_MS = 86_400_000;
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, dateStyle: "short" });
const timeFmt = new Intl.DateTimeFormat("en-AU", {
  timeZone: TZ,
  hour: "numeric",
  minute: "2-digit",
});
const readable = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));

type DetailRow = {
  date: string;
  start: string;
  patient: string;
  mrn: string;
  therapist: string;
  discipline: string;
  setting: string;
  purpose: string;
  status: string;
  minutes: number;
};

type ResultDoc = {
  _id: ObjectId;
  userId: ObjectId;
  createdAt: Date;
  title: string;
  query: CustomQuery;
  filters: string[];
  coverage: { complete: boolean; notes: string[] };
  columns: string[];
  rows: (string | number)[][];
  totals: { label: string; value: string }[];
  detail: DetailRow[];
  detailCount: number;
  detailTruncated: boolean;
  mix?: VisitMix;
};

async function results() {
  const { db } = await collections();
  return db.collection<ResultDoc>("askResults");
}

const statusOf = (a: AppointmentDoc): keyof typeof statusLabels => {
  if (a.status === "completed") return "completed";
  if (a.status === "cancelled" || a.status === "late-cancelled") return "cancelled";
  if (a.status === "no-show") return "dna";
  if (a.status === "aborted") return "incomplete";
  if (a.status === "rescheduled") return "rescheduled";
  return "booked";
};

const minutesOf = (a: AppointmentDoc) =>
  a.status === "completed"
    ? (a.checkOut?.minutes ?? Math.round((a.end.getTime() - a.start.getTime()) / 60_000))
    : 0;

/** Runs and saves a custom query; throws UserFacingError for an invalid or forbidden request. */
export async function runCustomReport(user: UserDoc, raw: unknown): Promise<CustomResultDto> {
  if (user.role !== "admin" || !can(user, PERMISSION))
    throw new UserFacingError("You don't have access to visit reports.", 400);
  const parsed = customQuerySchema.safeParse(raw);
  if (!parsed.success) throw new UserFacingError("That report request isn't valid.");
  const q = parsed.data;
  if (q.from > q.to) throw new UserFacingError("The start date is after the end date.");
  const span = (Date.parse(q.to) - Date.parse(q.from)) / DAY_MS + 1;
  if (span > MAX_RANGE_DAYS) throw new UserFacingError("Choose a period of a year or less.");

  const { appointments, clients, therapists } = await collections();
  const range = {
    $gte: new Date(`${q.from}T00:00:00${OFFSET}`),
    $lt: new Date(new Date(`${q.to}T00:00:00${OFFSET}`).getTime() + DAY_MS),
  };
  const [visits, clientList, staff] = await Promise.all([
    appointments
      .find(
        { start: range, ...(q.therapistId ? { therapistId: new ObjectId(q.therapistId) } : {}) },
        {
          projection: {
            therapistId: 1,
            clientId: 1,
            discipline: 1,
            start: 1,
            end: 1,
            status: 1,
            checkOut: 1,
            modality: 1,
            needId: 1,
            purpose: 1,
            "site.location": 1,
          },
        },
      )
      .sort({ start: 1 })
      .toArray(),
    clients
      .find({}, { projection: { name: 1, mrn: 1, "needs.id": 1, "needs.location": 1 } })
      .toArray() as Promise<ClientDoc[]>,
    therapists.find({}, { projection: { name: 1, discipline: 1 } }).toArray() as Promise<
      TherapistDoc[]
    >,
  ]);
  const clientById = new Map(clientList.map((c) => [String(c._id), c]));
  const staffById = new Map(staff.map((t) => [String(t._id), t]));
  const therapistName = q.therapistId ? (staffById.get(q.therapistId)?.name ?? "") : "";
  if (q.therapistId && !therapistName) throw new UserFacingError("That therapist wasn't found.");

  // Coverage: a visit whose setting can't be worked out is counted but flagged.
  let unknownSetting = 0;
  const rowsIn = visits.flatMap((a) => {
    const need = clientById.get(String(a.clientId))?.needs?.find((n) => n.id === a.needId);
    // No site, no referral location and not by video: the setting is assumed to be a home visit,
    // as everywhere else in reports, and the result says how many were assumed.
    if (a.modality !== "Telehealth" && !a.site?.location && !need?.location) unknownSetting++;
    const setting: string = modeOf(a.site?.location ?? need?.location, a.modality);
    const status = statusOf(a);
    const purpose = a.purpose ?? "Not recorded";
    if (q.settings.length && !q.settings.includes(setting as (typeof q.settings)[number]))
      return [];
    if (q.disciplines.length && !q.disciplines.includes(a.discipline)) return [];
    if (q.purposes.length && !q.purposes.includes(purpose as (typeof q.purposes)[number]))
      return [];
    if (q.statuses.length && !q.statuses.includes(status)) return [];
    return [{ a, setting, status, purpose }];
  });

  const keyOf = (r: (typeof rowsIn)[number], d: GroupDimension) =>
    d === "setting"
      ? r.setting
      : d === "status"
        ? statusLabels[r.status]
        : d === "discipline"
          ? r.a.discipline
          : d === "purpose"
            ? r.purpose
            : d === "therapist"
              ? (staffById.get(String(r.a.therapistId))?.name ?? "Unknown therapist")
              : dayFmt.format(r.a.start);

  // Grouped table: one row per value of the first dimension; with two, the second becomes columns.
  const [d1, d2] = q.groupBy as [GroupDimension, GroupDimension | undefined];
  const firstKeys = [...new Set(rowsIn.map((r) => keyOf(r, d1)))].sort();
  const secondKeys = d2 ? [...new Set(rowsIn.map((r) => keyOf(r, d2)))].sort() : [];
  const columns = [dimensionLabels[d1], ...(d2 ? secondKeys : []), "Visits", "Hours"];
  const rows = firstKeys.map((k) => {
    const mine = rowsIn.filter((r) => keyOf(r, d1) === k);
    const hours = Math.round(mine.reduce((s, r) => s + minutesOf(r.a), 0) / 6) / 10;
    return [
      k,
      ...secondKeys.map((k2) => mine.filter((r) => d2 && keyOf(r, d2) === k2).length),
      mine.length,
      hours,
    ];
  });
  if (rows.length)
    rows.push([
      "Total",
      ...secondKeys.map((k2) => rowsIn.filter((r) => d2 && keyOf(r, d2) === k2).length),
      rowsIn.length,
      Math.round(rowsIn.reduce((s, r) => s + minutesOf(r.a), 0) / 6) / 10,
    ]);

  const count = (s: keyof typeof statusLabels) => rowsIn.filter((r) => r.status === s).length;
  const totals = [
    { label: "Visits", value: String(rowsIn.length) },
    { label: "Completed", value: String(count("completed")) },
    { label: "Cancelled", value: String(count("cancelled")) },
    { label: "Did not attend", value: String(count("dna")) },
    { label: "Booked", value: String(count("booked")) },
  ];

  const filters = [
    `Dates: ${q.from === q.to ? readable(q.from) : `${readable(q.from)} to ${readable(q.to)}`} (${TZ.split("/")[1]} time)`,
    ...(q.settings.length ? [`Settings: ${q.settings.join(", ")}`] : []),
    ...(q.disciplines.length ? [`Discipline: ${q.disciplines.join(", ")}`] : []),
    ...(q.purposes.length ? [`Purpose: ${q.purposes.join(", ")}`] : []),
    ...(q.statuses.length ? [`Status: ${q.statuses.map((s) => statusLabels[s]).join(", ")}`] : []),
    ...(therapistName ? [`Therapist: ${therapistName}`] : []),
    `Grouped by: ${q.groupBy.map((d) => dimensionLabels[d]).join(" and ")}`,
  ];
  const coverage = {
    complete: unknownSetting === 0,
    notes: unknownSetting
      ? [
          `${unknownSetting} visit${unknownSetting === 1 ? "" : "s"} had no recorded site or referral location and ${unknownSetting === 1 ? "is" : "are"} counted as home visits.`,
        ]
      : [],
  };

  const detailAll: DetailRow[] = rowsIn.map((r) => {
    const c = clientById.get(String(r.a.clientId));
    return {
      date: dayFmt.format(r.a.start),
      start: timeFmt.format(r.a.start).toLowerCase(),
      patient: c?.name ?? "Unknown patient",
      mrn: c?.mrn ?? "",
      therapist: staffById.get(String(r.a.therapistId))?.name ?? "Unknown therapist",
      discipline: r.a.discipline,
      setting: r.setting,
      purpose: r.purpose,
      status: statusLabels[r.status],
      minutes: minutesOf(r.a),
    };
  });
  const titleWord: Record<string, string> = {
    setting: "place",
    status: "whether they went ahead",
    discipline: "therapy",
    purpose: "what they were for",
    therapist: "therapist",
    date: "date",
  };
  const title = `Visits by ${q.groupBy.map((d) => titleWord[d] ?? d).join(" and ")}`;
  const doc: ResultDoc = {
    _id: new ObjectId(),
    userId: user._id,
    createdAt: new Date(),
    title,
    query: q,
    filters,
    coverage,
    columns,
    rows,
    totals,
    detail: detailAll.slice(0, DETAIL_LIMIT),
    detailCount: detailAll.length,
    detailTruncated: detailAll.length > DETAIL_LIMIT,
    mix: visitMix(
      rowsIn.map((r) => ({ setting: r.setting, discipline: r.a.discipline, purpose: r.purpose })),
    ),
  };
  await (await results()).insertOne(doc);
  await audit(user, `Ran a custom visits report (${filters.join(" · ")})`, null);
  return toDto(doc);
}

const toDto = (d: ResultDoc): CustomResultDto => ({
  id: d._id.toHexString(),
  title: d.title,
  generatedAt: d.createdAt.toISOString(),
  query: d.query,
  filters: d.filters,
  coverage: d.coverage,
  definitions: metricDefinitions,
  columns: d.columns,
  rows: d.rows,
  totals: d.totals,
  detailCount: d.detailCount,
  detailTruncated: d.detailTruncated,
  ...(d.mix ? { mix: d.mix } : {}),
});

/** A saved result, permissions checked again on every open. */
export async function getCustomResult(user: UserDoc, id: string) {
  if (user.role !== "admin" || !can(user, PERMISSION))
    throw new UserFacingError("You don't have access to visit reports.", 400);
  if (!/^[a-f0-9]{24}$/.test(id)) throw new UserFacingError("Report not found.", 404);
  const doc = await (await results()).findOne({ _id: new ObjectId(id) });
  if (!doc) throw new UserFacingError("Report not found.", 404);
  return doc;
}

export async function customResultDto(user: UserDoc, id: string) {
  return toDto(await getCustomResult(user, id));
}

/** One page of detail rows from a saved result. */
export async function customResultRows(user: UserDoc, id: string, page: number, size = 50) {
  const doc = await getCustomResult(user, id);
  const p = Math.max(1, Math.floor(page) || 1);
  const n = Math.min(200, Math.max(10, Math.floor(size) || 50));
  return {
    page: p,
    size: n,
    total: doc.detail.length,
    truncated: doc.detailTruncated,
    rows: doc.detail.slice((p - 1) * n, p * n),
  };
}

/** Runs the same query again: a refresh is a new result with its own ID. */
export async function refreshCustomResult(user: UserDoc, id: string) {
  const doc = await getCustomResult(user, id);
  return runCustomReport(user, doc.query);
}

export type { ResultDoc as CustomResultDoc };
