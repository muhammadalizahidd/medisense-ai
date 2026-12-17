/*
 * Removes the test data listed in the 17 Dec number-fixes checklist.
 *
 * Preview (changes nothing):  node --env-file=.env.local scripts/clean-test-data.mjs
 * Apply:                      node --env-file=.env.local scripts/clean-test-data.mjs --apply
 * Every record it changes or deletes is first copied to the `demoBackup` collection.
 */
import { MongoClient, ObjectId } from "mongodb";

const apply = process.argv.includes("--apply");
const client = await new MongoClient(
  process.env.CONNECTION_STRING ?? process.env.MONGODB_URI,
).connect();
const db = client.db(process.env.MONGODB_DB ?? "Medisense");
const runAt = new Date();

const backup = (name, doc) =>
  db.collection("demoBackup").insertOne({
    runAt,
    collection: name,
    document: structuredClone(doc),
    reason: "clean-test-data",
    _id: new ObjectId(),
  });

async function change(name, doc, set, what) {
  console.log(`change  ${name}  ${what}`);
  if (!apply) return;
  await backup(name, doc);
  await db.collection(name).updateOne({ _id: doc._id }, { $set: set });
}

async function remove(name, filter, what) {
  const docs = await db.collection(name).find(filter).toArray();
  if (!docs.length) return;
  console.log(`delete  ${name}  ${docs.length} × ${what}`);
  if (!apply) return;
  for (const doc of docs) await backup(name, doc);
  await db.collection(name).deleteMany({ _id: { $in: docs.map((d) => d._id) } });
}

/** Every string inside a record, with its path, so stray test text is found wherever it sits. */
function* strings(value, path = "") {
  if (typeof value === "string") yield [path, value];
  else if (
    value &&
    typeof value === "object" &&
    !(value instanceof ObjectId || value instanceof Date)
  )
    for (const [key, inner] of Object.entries(value))
      yield* strings(inner, path ? `${path}.${key}` : key);
}

const REPLACE = [
  [/\bdfsf\b/g, "22 Enoggera Terrace"],
  [/^.*\b(johar town|Garrison Garden)\b.*$/i, "22 Buckland Road, Nundah, QLD 4012"],
  [/\bLahore\b/g, "Nundah"],
  [/\bHasan khan\b/g, "Hasan Khan"],
  [/\b23 of 5 safe\b/g, "3 of 5 safe"],
];

for (const name of [
  "clients",
  "appointments",
  "assessments",
  "referrals",
  "opsTasks",
  "careTasks",
]) {
  for (const doc of await db.collection(name).find().toArray()) {
    const set = {};
    for (const [path, value] of strings(doc)) {
      const next = REPLACE.reduce((v, [from, to]) => v.replace(from, to), value);
      if (next !== value) set[path] = next;
    }
    // "something" typed as a placeholder: a real referral reason, or nothing in the other fields.
    for (const [path, value] of strings(doc)) {
      if (!/^something$/i.test(value.trim())) continue;
      set[path] = /(concern|reason|reportedDiagnosis\.text)$/.test(path)
        ? "Trouble managing showering and dressing at home"
        : "";
    }
    // A score stored as a number with its unit beside it.
    for (const [path, value] of strings(doc)) {
      if (value !== "23" || !path.endsWith(".value")) continue;
      const unit = path
        .replace(/value$/, "unit")
        .split(".")
        .reduce((o, k) => o?.[k], doc);
      if (unit === "of 5 safe") set[path] = "3";
    }
    for (const [path, value] of Object.entries(set))
      await change(name, doc, { [path]: value }, `${path} → "${value}"`);
  }
}

/* A visit moved by the early-start bug goes back to the date it was booked for. */
const moved = await db
  .collection("audit")
  .find({
    action: /^Started early: the visit booked for .* moved to /,
    clientId: { $in: await db.collection("clients").distinct("_id", { name: "Affaq Kamal" }) },
  })
  .toArray();
for (const entry of moved) {
  const found = /booked for \w+,? (\d{1,2}) (\w{3}),? (\d{1,2}):(\d{2}) (am|pm)/.exec(entry.action);
  if (!found) continue;
  const [, day, month, hour, minute, half] = found;
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  const h = (Number(hour) % 12) + (half === "pm" ? 12 : 0);
  // A booking in an earlier month than the day it was started is next year's.
  const at = months.indexOf(month);
  const year = entry.at.getUTCFullYear() + (entry.at.getUTCMonth() - at > 6 ? 1 : 0);
  const start = new Date(Date.UTC(year, at, Number(day), h - 10, Number(minute)));
  const visits = await db
    .collection("appointments")
    .find({ clientId: entry.clientId, "checkIn.at": { $exists: true } })
    .toArray();
  const visit = visits.find((v) => Math.abs(v.start - entry.at) < 120_000);
  if (!visit) continue;
  const end = new Date(start.getTime() + (visit.end - visit.start));
  await change(
    "appointments",
    visit,
    { start, end },
    `${visit.ref} back to ${start.toISOString()}`,
  );
}

/* One person can't be both a patient and a therapist: the staff member is renamed. */
for (const name of ["therapists", "users"]) {
  const filter = { name: "Arslan Zafar", ...(name === "users" ? { role: "therapist" } : {}) };
  for (const doc of await db.collection(name).find(filter).toArray())
    await change(name, doc, { name: "Daniel Reid" }, `staff "Arslan Zafar" → "Daniel Reid"`);
}

/* The same patient's visit at the same time is one visit; the copies go. */
const copies = await db
  .collection("appointments")
  .aggregate([
    {
      $group: {
        _id: { c: "$clientId", t: "$therapistId", s: "$start" },
        ids: { $push: "$_id" },
        n: { $sum: 1 },
      },
    },
    { $match: { n: { $gt: 1 } } },
  ])
  .toArray();
for (const group of copies) {
  const [, ...extra] = (
    await db
      .collection("appointments")
      .find({ _id: { $in: group.ids } })
      .toArray()
  ).sort((a, b) => Number(Boolean(b.note || b.checkIn)) - Number(Boolean(a.note || a.checkIn)));
  const spare = extra.filter((v) => !v.note && !v.checkIn).map((v) => v._id);
  await remove("appointments", { _id: { $in: spare } }, "duplicate visit");
}

/* QA patients and everything filed against them. */
const qa = await db
  .collection("clients")
  .find({ name: { $in: ["Medisense QA Wattle", "Scheduling QA Bluegum"] } })
  .toArray();
for (const c of qa) {
  for (const name of [
    "appointments",
    "assessments",
    "assignments",
    "plans",
    "clinicalDocs",
    "opsTasks",
    "careTasks",
    "conversations",
    "referrals",
  ])
    await remove(name, { clientId: c._id }, `${c.name}`);
  await remove("clients", { _id: c._id }, c.name);
}

console.log(apply ? "Done." : "Preview only. Run again with --apply to make these changes.");
await client.close();
