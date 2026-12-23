import { SERVICE_NAME, type FlowState, type LiveMatch, type Patient, type Referral } from "./types";

/*
 * Whether a new referral is someone Medisense already knows. Name, date of birth, mobile and
 * Medicare number are compared with every open referral and patient. The rule only points; a person
 * decides.
 */

export type MatchTarget =
  | { kind: "referral"; id: string; referral: Referral }
  | { kind: "patient"; id: string; patient: Patient; referral?: Referral }
  | { kind: "record"; id: string; record: LiveMatch };
export type Match = MatchTarget & { name: string; strong: boolean; why: string[] };

/** What matching needs, so a form still being filled in can be checked too. */
export type MatchProbe = Pick<
  Referral,
  "id" | "first" | "last" | "dob" | "medicare" | "notSame" | "liveMatches" | "patientId"
> & { bookingContact: Pick<Referral["bookingContact"], "phone"> };

const digits = (v?: string) => (v ?? "").replace(/\D/g, "").replace(/^61/, "0");
const plain = (v: string) => v.toLowerCase().replace(/[^a-z]/g, "");
const nameOf = (r: Pick<Referral, "first" | "last">) => plain(`${r.first}${r.last}`);

type Person = { name: string; last: string; dob: string; mobile: string; medicare: string };
const personOf = (r: MatchProbe): Person => ({
  name: nameOf(r),
  last: plain(r.last),
  dob: r.dob,
  mobile: digits(r.bookingContact.phone),
  medicare: digits(r.medicare),
});

function compare(a: Person, b: Person) {
  const why: string[] = [];
  const name = a.name !== "" && a.name === b.name;
  const dob = a.dob !== "" && a.dob === b.dob;
  const mobile = a.mobile.length >= 9 && a.mobile === b.mobile;
  const medicare = a.medicare.length >= 10 && a.medicare.slice(0, 10) === b.medicare.slice(0, 10);
  if (name) why.push("name");
  if (dob) why.push("date of birth");
  if (mobile) why.push("mobile");
  if (medicare) why.push("Medicare number");
  const otherDob = a.dob !== "" && b.dob !== "" && !dob;
  // A family shares a surname, a mobile and a Medicare card, so those need a name or birthday too.
  const strong =
    (name && !otherDob && (dob || mobile || medicare)) || (dob && (mobile || medicare));
  const weak = name || (dob && a.last === b.last) || medicare || mobile;
  return strong ? { strong: true, why } : weak ? { strong: false, why } : null;
}

const key = (m: MatchTarget) => `${m.kind}:${m.id}`;

/** Everyone this referral might be, the likeliest first. People already ruled out are left out. */
export function matchesFor(s: FlowState, r: MatchProbe): Match[] {
  const me = personOf(r);
  // A number held by several people is an office or a placeholder, so it says nothing about who.
  const holders = new Set(
    s.referrals
      .filter((x) => x.id !== r.id && digits(x.bookingContact.phone) === me.mobile)
      .map(nameOf),
  );
  if (holders.size > 3) me.mobile = "";
  const out: Match[] = [];
  const add = (target: MatchTarget, name: string, other: Person) => {
    if (r.notSame?.includes(key(target))) return;
    const found = compare(me, other);
    if (found) out.push({ ...target, name, ...found });
  };
  for (const x of s.referrals) {
    if (x.id === r.id || x.stage === "declined" || x.notSame?.includes(`referral:${r.id}`))
      continue;
    // Once accepted, the patient below stands for it.
    if (x.patientId && s.patients.some((p) => p.id === x.patientId)) continue;
    add({ kind: "referral", id: x.id, referral: x }, `${x.first} ${x.last}`, personOf(x));
  }
  for (const p of s.patients) {
    if (p.id === r.patientId) continue;
    const from = s.referrals.find((x) => x.patientId === p.id && x.id !== r.id);
    const parts = p.name.split(" ");
    add({ kind: "patient", id: p.id, patient: p, referral: from }, p.name, {
      name: plain(p.name),
      last: plain(parts.at(-1) ?? ""),
      dob: from?.dob ?? "",
      mobile: digits(p.contact.phone),
      medicare: digits(from?.medicare),
    });
  }
  for (const c of r.liveMatches ?? []) {
    if (s.patients.some((p) => p.liveClientId === c.id)) continue;
    add({ kind: "record", id: c.id, record: c }, c.name, {
      name: plain(c.name),
      last: plain(c.name.split(" ").at(-1) ?? ""),
      dob: c.dob,
      mobile: digits(c.phone),
      medicare: digits(c.medicare),
    });
  }
  return out.sort((a, b) => Number(b.strong) - Number(a.strong) || b.why.length - a.why.length);
}

export type RowResult = "Same" | "Fills a gap" | "Adds a service" | "Different" | "Kept";
export type CompareRow = {
  key: string;
  label: string;
  incoming: string;
  existing: string;
  result: RowResult;
};

const services = (list: Referral["services"]) => list.map((x) => SERVICE_NAME[x.discipline]);

/** The side-by-side rows: the new referral against what is already on record. */
export function compareRows(r: Referral, m: MatchTarget): CompareRow[] {
  const ex = m.kind === "referral" ? m.referral : m.kind === "patient" ? m.referral : undefined;
  const p = m.kind === "patient" ? m.patient : undefined;
  const c = m.kind === "record" ? m.record : undefined;
  const same = (a: string, b: string) => {
    const clean = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
    return clean(a) === clean(b);
  };
  // The database hands back null for a detail nobody gave.
  const row = (
    k: string,
    label: string,
    given?: string | null,
    known?: string | null,
    number = false,
  ) => {
    const [incoming, existing] = [given ?? "", known ?? ""];
    if (!incoming && !existing) return [];
    const equal = number ? digits(incoming) === digits(existing) : same(incoming, existing);
    const result: RowResult = !existing
      ? "Fills a gap"
      : !incoming
        ? "Kept"
        : equal
          ? "Same"
          : "Different";
    return [{ key: k, label, incoming, existing, result }];
  };
  const had = ex ? services(ex.services) : p ? [SERVICE_NAME[p.discipline]] : (c?.services ?? []);
  const fresh = services(r.services).filter((x) => !had.includes(x));
  const address = (x?: { address: string; suburb: string }) =>
    x ? x.address.replace(/^[,\s]+/, "").trim() : "";
  return [
    ...row(
      "name",
      "Name",
      `${r.first} ${r.last}`,
      ex ? `${ex.first} ${ex.last}` : (p?.name ?? c?.name),
    ),
    ...row("dob", "Date of birth", r.dob, ex?.dob ?? c?.dob),
    ...row(
      "phone",
      "Mobile",
      r.bookingContact.phone,
      ex?.bookingContact.phone ?? p?.contact.phone ?? c?.phone,
      true,
    ),
    ...row("medicare", "Medicare number", r.medicare, ex?.medicare ?? c?.medicare, true),
    ...row("address", "Address", address(r), ex ? address(ex) : p ? address(p) : c?.suburb),
    ...row(
      "contact",
      "Who books visits",
      r.bookingContact.name,
      ex?.bookingContact.name ?? p?.contact.name,
    ),
    ...row("program", "Funding", r.program, ex?.program ?? p?.program ?? c?.program),
    ...row("planLine", "Funding details", r.planLine, ex?.planLine),
    ...(r.services.length || had.length
      ? [
          {
            key: "services",
            label: "Therapy",
            incoming: services(r.services).join(", "),
            existing: had.join(", "),
            result: (fresh.length
              ? "Adds a service"
              : r.services.length
                ? "Same"
                : "Kept") as RowResult,
          },
        ]
      : []),
    ...row("diagnosis", "Reason for referral", r.diagnosis, ex?.diagnosis ?? p?.diagnosis),
    ...row("goals", "Goals", r.goals, ex?.goals),
    ...row("referrer", "Referred by", r.referrer.name, ex?.referrer.name),
  ];
}

/** Marks a new referral when it is likely someone already known, so nobody reviews it twice. */
export function flagDuplicates(s: FlowState, r: Referral) {
  const strong = matchesFor(s, r).some((m) => m.strong);
  const others = r.pills.filter((p) => p.label !== "Possible duplicate");
  if (strong) {
    r.pills = [
      { label: "Possible duplicate", tone: "over" },
      ...others.filter((p) => p.tone !== "healthy"),
    ];
  } else {
    r.pills = others.length ? others : [{ label: "All checks passed", tone: "healthy" }];
  }
  r.checks = r.checks.map((c) =>
    c.label.toLowerCase().includes("duplicate") ? { ...c, ok: strong ? "pending" : true } : c,
  );
  return strong;
}
