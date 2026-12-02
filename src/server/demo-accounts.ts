import "server-only";
import { connection } from "next/server";
import { clinicians } from "@/data/clinicians";
import { appsForRole } from "@/lib/permissions/apps";
import type { DemoAccount } from "@/lib/live/types";
import { collections, DatabaseUnavailable } from "./db";
import { heldPermissions, loadPermissions } from "./permissions";
import { PORTAL_MRN } from "./portal-seed";
import { staffEmail } from "./seed";

/*
 * The demo accounts behind one-click sign-in, shared by the website's sign-in page and the mobile
 * apps so both always offer the same people. HIDE_TEST_ACCOUNTS=1 removes them once real people
 * use the system.
 */

export const demoEnabled = () => process.env.HIDE_TEST_ACCOUNTS !== "1";

/**
 * Demo patients with an app account. The browser only ever sees the id; the server finds the
 * record by MRN (Harper, the seeded portal patient) or by name.
 */
export const DEMO_PATIENTS: { id: string; name: string; mrn?: string }[] = [
  { id: "harper", name: "Harper Nguyen", mrn: PORTAL_MRN },
  { id: "noah", name: "Noah Bennett" },
  { id: "leila", name: "Leila Haddad" },
  { id: "marcus", name: "Marcus Doyle" },
];

const patientAccounts = (): DemoAccount[] =>
  DEMO_PATIENTS.map(({ id, name }) => ({ id, name, role: "Patient" }));

const adminAccounts: DemoAccount[] = [
  ["Neil Hensley", "Super Admin · Clinical Lead"],
  ["Jo Marsh", "Admin · Intake, scheduling, finance"],
  ["Morgan Blake", "Admin · Finance Manager (approvals)"],
  ["Sam Rivera", "Admin · Intake and scheduling (no finance)"],
].map(([name = "", role = ""]) => ({ id: staffEmail(name), name, role }));

/** Sarah leads: the demo story follows her. */
const therapistIds = [
  "sarah-thompson",
  "emma-clarke",
  "daniel-okafor",
  "olivia-reyes",
  "nadia-hassan",
  "aisha-karim",
];

const therapistAccounts: DemoAccount[] = therapistIds.flatMap((id) => {
  const c = clinicians.find((x) => x.id === id);
  return c ? [{ id: staffEmail(c.name), name: c.name, role: c.discipline }] : [];
});

/**
 * The demo staff account behind a quick sign-in id. A demo account may have been given a real
 * inbox (to receive emails), so it is also found by name, not only by its demo address.
 */
export function staffDemoAccount(id: string) {
  return [...adminAccounts, ...therapistAccounts].find((a) => a.id === id) ?? null;
}

/** The staff accounts the website's sign-in page lists. */
export function websiteDemoAccounts(): DemoAccount[] | null {
  return demoEnabled() ? [...adminAccounts, ...therapistAccounts, ...patientAccounts()] : null;
}

/** Only admins whose role switches the staff app on; anyone else would be sent elsewhere. */
async function withStaffApp(accounts: DemoAccount[]) {
  try {
    const { users } = await collections();
    const found = await users
      .find({
        role: "admin",
        $or: [
          { email: { $in: accounts.map((a) => a.id) } },
          { name: { $in: accounts.map((a) => a.name) } },
        ],
      })
      .toArray();
    const open = new Set<string>();
    for (const user of found) {
      await loadPermissions(user);
      const apps = appsForRole(user.role, heldPermissions(user), user.staffRoles);
      if (!user.disabled && apps.mobile.staff) open.add(user.name);
    }
    return accounts.filter((a) => open.has(a.name));
  } catch (error) {
    // The app's own sign-in explains that the database can't be reached.
    if (error instanceof DatabaseUnavailable) return [];
    throw error;
  }
}

/** One mobile app's own kind of account. */
export async function appDemoAccounts(app: "therapist" | "staff" | "patient") {
  await connection();
  if (!demoEnabled()) return [];
  if (app === "therapist") return therapistAccounts;
  if (app === "staff") return withStaffApp(adminAccounts);
  return patientAccounts();
}
