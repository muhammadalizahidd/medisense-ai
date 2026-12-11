#!/usr/bin/env node
// Moves every assessment that still uses the old step flow onto the unified workspace (decided
// 11 Dec 2026). Each record gets an `ot` flow on its own template's question bank, with what it
// already holds carried over: observations become answers and area notes, the old report text
// becomes the interpretation and extra report sections, the outcome note the final remarks.
// Nothing else in the record changes. Before any write, every record it will touch is copied to
// the assessExtBackup20261211 collection, so the change can be undone. Running it twice changes
// nothing: only records without a flow are touched.
// Usage: node --experimental-strip-types scripts/migrate-unified-assessments.mjs [--dry-run]
import { existsSync, readFileSync } from "node:fs";
import { MongoClient } from "mongodb";
import { templates } from "../src/lib/live/templates.ts";

const env = { ...process.env };
if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && env[m[1]] === undefined) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const uri = env.CONNECTION_STRING ?? env.MONGODB_URI;
if (!uri) throw new Error("CONNECTION_STRING is not set.");
const dryRun = process.argv.includes("--dry-run");
const BACKUP = "assessExtBackup20261211";

/** The same keys ot-flow.ts builds its question ids from. */
const keyOf = (s) => s.replace(/\W/g, "");
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const LEVELS = new Set([
  "Independent",
  "Modified independent",
  "Supervision",
  "Verbal prompting",
  "Partial physical assistance",
  "Full assistance / dependent",
  "Not assessed",
]);
const VISIT = {
  Home: "Home visit",
  Telehealth: "Telehealth",
  Community: "Clinic",
  School: "Clinic",
};

function flowFor(e) {
  const tpl =
    templates.find((t) => t.id === e.templateId) ?? templates.find((t) => t.id === "custom");
  const bank = tpl.id;
  const answers = {};
  const notes = new Map();
  const loose = [];
  const used = new Set();
  for (const o of e.observations ?? []) {
    if (o.accepted === false) continue;
    const d = tpl.domains.find(
      (x) => norm(x.key) === norm(o.domain) || norm(x.title) === norm(o.domain),
    );
    const text = [o.notes, o.result && o.result !== "Completed safely" ? o.result : ""]
      .filter(Boolean)
      .join(" ");
    if (!d) {
      if (text) loose.push(`${o.domain} · ${o.item}: ${text}`);
      continue;
    }
    used.add(d.key);
    const item = d.items.find((x) => norm(x) === norm(o.item));
    if (item && LEVELS.has(o.performance))
      answers[`${bank}:${d.key}:${keyOf(item)}`] = o.performance;
    if (text) {
      const list = notes.get(d.key) ?? [];
      list.push(item ? `${item}: ${text}` : `${o.item}: ${text}`);
      notes.set(d.key, list);
    }
  }
  for (const [k, list] of notes) answers[`${bank}:${k}:notes`] = list.join("\n");
  const concerns = (e.observations ?? []).find(
    (o) => /concern|summary|goal/i.test(o.domain) && o.notes,
  );
  if (concerns) answers[`${bank}:concerns`] = concerns.notes;
  const scenarios = (used.size ? tpl.domains.filter((d) => used.has(d.key)) : tpl.domains)
    .slice(0, 16)
    .map((d) => `${bank}:${d.key}`);
  const report = e.report ?? null;
  const signed = Boolean(e.submitted) || e.coSign?.state === "Signed";
  return {
    bank,
    present: ["Patient"],
    visitType: VISIT[e.mode] ?? "",
    doorstep: { read: true, checkIn: true },
    identity: true,
    consentAssess: e.consent === "Obtained",
    consentShare: false,
    consentPhotos: Boolean(e.photoConsent),
    historyVerified: true,
    precautions: e.risk === "Concern" && e.riskNote ? [e.riskNote.slice(0, 120)] : [],
    scenarios,
    answers,
    recsAgreed: [],
    interpretation: (report?.text ?? "").trim(),
    strengths: [],
    limits: [],
    nextStep: e.outcome === "Treatment recommendation" ? "Start treatment plan" : e.outcome || "",
    nextOwner: "",
    nextDue: "",
    leadTold: false,
    confirm: signed,
    report: {
      sections: {},
      extra: (report?.sections ?? [])
        .filter((s) => s.body && s.body.trim())
        .map((s, i) => ({
          id: `migrated-${i + 1}`,
          heading: s.heading || "Findings",
          body: s.body,
        })),
    },
    remarks: (e.outcomeNote ?? "").trim(),
    clinicalNotes: loose.join("\n"),
    comments: [],
    review: { rescore: {}, comments: "", outcome: "", confirm: false, signed: null },
  };
}

const client = new MongoClient(uri);
await client.connect();
try {
  const db = client.db(env.MONGODB_DB ?? "Medisense");
  const col = db.collection("assessExt");
  const old = await col.find({ ot: { $exists: false } }).toArray();
  const byTemplate = {};
  let answered = 0;
  let withReport = 0;
  const flows = old.map((e) => {
    const f = flowFor(e);
    byTemplate[f.bank] = (byTemplate[f.bank] ?? 0) + 1;
    if (Object.keys(f.answers).length) answered += 1;
    if (f.interpretation || f.report.extra.length) withReport += 1;
    return [e, f];
  });
  console.log(`${old.length} assessments to move onto the unified workspace.`);
  console.log(`  by template: ${JSON.stringify(byTemplate)}`);
  console.log(
    `  with carried-over answers: ${answered}; with carried-over report text: ${withReport}`,
  );
  if (flows[0]) console.log("  example:", JSON.stringify(flows[0][1]).slice(0, 600));
  if (dryRun || !old.length) {
    console.log(dryRun ? "Dry run: nothing written." : "Nothing to do.");
  } else {
    await db
      .collection(BACKUP)
      .bulkWrite(
        old.map((e) => ({ replaceOne: { filter: { _id: e._id }, replacement: e, upsert: true } })),
      );
    console.log(`Backed up ${old.length} records to ${BACKUP}.`);
    const res = await col.bulkWrite(
      flows.map(([e, f]) => ({
        updateOne: { filter: { _id: e._id, ot: { $exists: false } }, update: { $set: { ot: f } } },
      })),
    );
    console.log(`Moved ${res.modifiedCount} assessments.`);
  }
} finally {
  await client.close();
}
