import "server-only";
import { createHash } from "node:crypto";
import { MongoClient, MongoNetworkError, MongoServerSelectionError, type Db } from "mongodb";
import type {
  AppointmentDoc,
  AssessmentDoc,
  AssignmentDoc,
  AuditDoc,
  ClientDoc,
  ConversationDoc,
  DirectChatDoc,
  DocumentDoc,
  EventDoc,
  InvoiceDoc,
  MessageDoc,
  NotificationDoc,
  PlanDoc,
  ReferralDoc,
  SessionDoc,
  PatientAccessDoc,
  TelehealthDoc,
  FundingPlanDoc,
  PayerDoc,
  PayRateDoc,
  PriceItemDoc,
  AgreementDoc,
  FundingAckDoc,
  BillableDoc,
  ClaimDoc,
  PaymentDoc,
  StatementLineDoc,
  AdjustmentDoc,
  PlatformDoc,
  RoleDoc,
  TherapistDoc,
  UserDoc,
  OpsApprovalDoc,
  OpsMessageDoc,
  OpsReviewDoc,
  ReportExportDoc,
  ReportInsightDoc,
  ReportScheduleDoc,
  ReportViewDoc,
  OpsRuleDoc,
  OpsRunDoc,
  OpsTaskDoc,
} from "./models";
import { migrate } from "./migrate";
import { seedIfEmpty } from "./seed";

const DATABASE = process.env.MONGODB_DB ?? "Medisense";

type Cache = { ready: Promise<Db> };
const globalCache = globalThis as unknown as { __medisenseMongo?: Cache };

/** Thrown when the database can't be used, so routes can answer with a clear 503. */
export class DatabaseUnavailable extends Error {
  readonly dbUnavailable = true;
  override name = "DatabaseUnavailable";

  /**
   * In dev, Next can load this module more than once, so the class thrown in one bundle isn't the
   * class another checks against and `instanceof` fails, turning a 503 into a 500. A marker on the
   * error makes the check work across copies.
   */
  static override [Symbol.hasInstance](value: unknown) {
    return (
      Function.prototype[Symbol.hasInstance].call(this, value) ||
      (value instanceof Error && "dbUnavailable" in value && value.dbUnavailable === true)
    );
  }
}

function connectionString() {
  const value = process.env.CONNECTION_STRING ?? process.env.MONGODB_URI;
  if (!value) throw new DatabaseUnavailable("No database connection string is set.");
  return value;
}

/**
 * Indexes, the empty-database seed and the migrations only need to run once per version of that
 * code, not every time a server starts. On a serverless host every new instance starts cold, and
 * this setup is dozens of round trips to the database, so it ran before nearly every first
 * request. The version is a fingerprint of the setup code itself: change an index or a migration
 * and the next start runs it once, with nothing to remember to bump.
 */
const SETUP_VERSION = createHash("sha256")
  .update(`${prepareSchema.toString()}|${seedIfEmpty.toString()}|${migrate.toString()}`)
  .digest("hex")
  .slice(0, 16);

type SetupMarker = { _id: string; version: string; at: Date };

async function prepare(client: MongoClient) {
  await client.connect();
  const db = client.db(DATABASE);
  const marker = db.collection<SetupMarker>("setup");
  const done = await marker.findOne({ _id: "schema" });
  if (done?.version === SETUP_VERSION) return db;
  await prepareSchema(db);
  await seedIfEmpty(db);
  await migrate(db);
  await marker.updateOne(
    { _id: "schema" },
    { $set: { version: SETUP_VERSION, at: new Date() } },
    { upsert: true },
  );
  return db;
}

async function prepareSchema(db: Db) {
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("roles").createIndex({ slug: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("therapists").createIndex({ slug: 1 }, { unique: true }),
    db.collection("therapists").createIndex({ discipline: 1, region: 1 }),
    db.collection("clients").createIndex({ createdAt: -1 }),
    db.collection("assignments").createIndex({ therapistId: 1, status: 1 }),
    db.collection("assignments").createIndex({ clientId: 1 }),
    db
      .collection("appointments")
      .createIndex(
        { therapistId: 1, start: 1 },
        { unique: true, partialFilterExpression: { holdsSlot: true } },
      ),
    db.collection("appointments").createIndex({ clientId: 1, start: 1 }),
    db
      .collection("appointments")
      .createIndex(
        { idempotencyKey: 1 },
        { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } },
      ),
    db.collection("clients").createIndex({ "intake.state": 1 }),
    db.collection("clients").createIndex({ mrn: 1 }),
    db.collection("notifications").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("conversations").createIndex({ memberIds: 1 }),
    db.collection("conversations").createIndex({ clientId: 1, therapistId: 1 }, { unique: true }),
    db.collection("messages").createIndex({ conversationId: 1, createdAt: 1 }),
    db.collection("directChats").createIndex({ pairKey: 1 }, { unique: true }),
    db.collection("directChats").createIndex({ memberIds: 1 }),
    db.collection("events").createIndex({ createdAt: 1 }, { expireAfterSeconds: 86_400 }),
    db.collection("audit").createIndex({ clientId: 1, at: -1 }),
    db.collection("audit").createIndex({ referralId: 1, at: -1 }),
    db.collection("referrals").createIndex({ reference: 1 }, { unique: true }),
    db.collection("referrals").createIndex({ trackingHash: 1 }, { unique: true }),
    db.collection("referrals").createIndex({ status: 1, createdAt: -1 }),
    db.collection("documents").createIndex({ referralId: 1 }),
    db.collection("documents").createIndex({ clientId: 1 }),
    db.collection("assessments").createIndex({ clientId: 1, needId: 1, createdAt: -1 }),
    db.collection("plans").createIndex({ clientId: 1, needId: 1, createdAt: -1 }),
    db.collection("invoices").createIndex({ number: 1 }, { unique: true }),
    db.collection("invoices").createIndex({ clientId: 1, status: 1 }),
    db.collection("telehealth").createIndex({ appointmentId: 1 }, { unique: true }),
    db.collection("telehealth").createIndex({ tokenHash: 1 }),
    db.collection("fundingPlans").createIndex({ clientId: 1, start: -1 }),
    db.collection("fundingPlans").createIndex({ referralId: 1 }),
    db.collection("agreements").createIndex({ clientId: 1, createdAt: -1 }),
    db.collection("agreements").createIndex({ "link.hash": 1 }),
    db.collection("billables").createIndex({ sourceKey: 1 }),
    db.collection("billables").createIndex({ clientId: 1, start: -1 }),
    db.collection("payments").createIndex({ reference: 1 }),
    db.collection("billables").createIndex({ appointmentId: 1 }),
    db.collection("appointments").createIndex({ therapistId: 1, start: -1, status: 1 }),
    db.collection("payRates").createIndex({ therapistId: 1, seq: 1 }, { unique: true }),
    db.collection("payRates").createIndex({ therapistId: 1, effectiveFrom: -1 }),
    db
      .collection("opsTasks")
      .createIndex(
        { idemKey: 1 },
        { unique: true, partialFilterExpression: { idemKey: { $type: "string" } } },
      ),
    db.collection("opsTasks").createIndex({ status: 1, dueAt: 1 }),
    db.collection("opsRules").createIndex({ code: 1 }, { unique: true }),
    db.collection("opsRuns").createIndex({ at: -1 }),
    db.collection("opsRuns").createIndex({ key: 1 }),
    db.collection("opsApprovals").createIndex({ key: 1 }),
    db.collection("opsMessages").createIndex({ key: 1 }),
    db.collection("opsReviews").createIndex({ referralId: 1 }, { unique: true }),
    db.collection("reportExports").createIndex({ idemKey: 1, generatedAt: -1 }),
    db.collection("reportViews").createIndex({ ownerId: 1, name: 1 }),
  ]);
}

const ATTEMPTS = 3;

/**
 * A stalled TLS handshake (a busy dev server compiling, a flaky link) otherwise holds a request for
 * the driver's full 30 s and then fails for good. Failing fast and trying again on a fresh client
 * rides those out; only network-level errors retry, so a real setup error still surfaces at once.
 */
async function connectWithRetry(): Promise<Db> {
  let last: unknown;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const client = new MongoClient(connectionString(), {
      appName: "medisense",
      connectTimeoutMS: 10_000,
      serverSelectionTimeoutMS: 12_000,
      // Compressed on the wire: the server and the database can be far apart, and lists of
      // visits and tasks shrink several times over.
      compressors: ["zlib"],
    });
    try {
      return await prepare(client);
    } catch (error) {
      last = error;
      await client.close().catch(() => undefined);
      const retryable =
        error instanceof MongoNetworkError || error instanceof MongoServerSelectionError;
      if (!retryable || attempt === ATTEMPTS) break;
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  throw last;
}

export async function getDb(): Promise<Db> {
  if (!globalCache.__medisenseMongo) {
    const ready = connectWithRetry().catch((error: unknown) => {
      globalCache.__medisenseMongo = undefined;
      const reason = error instanceof Error ? error.message : "unknown error";
      throw new DatabaseUnavailable(`Database connection failed: ${reason}`);
    });
    globalCache.__medisenseMongo = { ready };
  }
  return globalCache.__medisenseMongo.ready;
}

/** Typed collections, so every query is checked against the models. */
export async function collections() {
  const db = await getDb();
  return {
    db,
    users: db.collection<UserDoc>("users"),
    roles: db.collection<RoleDoc>("roles"),
    platform: db.collection<PlatformDoc>("platform"),
    sessions: db.collection<SessionDoc>("sessions"),
    patientAccess: db.collection<PatientAccessDoc>("patientAccess"),
    therapists: db.collection<TherapistDoc>("therapists"),
    clients: db.collection<ClientDoc>("clients"),
    assignments: db.collection<AssignmentDoc>("assignments"),
    appointments: db.collection<AppointmentDoc>("appointments"),
    notifications: db.collection<NotificationDoc>("notifications"),
    conversations: db.collection<ConversationDoc>("conversations"),
    messages: db.collection<MessageDoc>("messages"),
    directChats: db.collection<DirectChatDoc>("directChats"),
    events: db.collection<EventDoc>("events"),
    audit: db.collection<AuditDoc>("audit"),
    referrals: db.collection<ReferralDoc>("referrals"),
    documents: db.collection<DocumentDoc>("documents"),
    assessments: db.collection<AssessmentDoc>("assessments"),
    plans: db.collection<PlanDoc>("plans"),
    invoices: db.collection<InvoiceDoc>("invoices"),
    telehealth: db.collection<TelehealthDoc>("telehealth"),
    fundingPlans: db.collection<FundingPlanDoc>("fundingPlans"),
    payers: db.collection<PayerDoc>("payers"),
    payRates: db.collection<PayRateDoc>("payRates"),
    priceItems: db.collection<PriceItemDoc>("priceItems"),
    agreements: db.collection<AgreementDoc>("agreements"),
    fundingAcks: db.collection<FundingAckDoc>("fundingAcks"),
    readinessReviews: db.collection<FundingAckDoc>("readinessReviews"),
    billables: db.collection<BillableDoc>("billables"),
    claims: db.collection<ClaimDoc>("claims"),
    payments: db.collection<PaymentDoc>("payments"),
    statement: db.collection<StatementLineDoc>("statementLines"),
    adjustments: db.collection<AdjustmentDoc>("adjustments"),
    opsTasks: db.collection<OpsTaskDoc>("opsTasks"),
    opsRules: db.collection<OpsRuleDoc>("opsRules"),
    opsRuns: db.collection<OpsRunDoc>("opsRuns"),
    opsApprovals: db.collection<OpsApprovalDoc>("opsApprovals"),
    opsMessages: db.collection<OpsMessageDoc>("opsMessages"),
    opsReviews: db.collection<OpsReviewDoc>("opsReviews"),
    reportViews: db.collection<ReportViewDoc>("reportViews"),
    reportSchedules: db.collection<ReportScheduleDoc>("reportSchedules"),
    reportExports: db.collection<ReportExportDoc>("reportExports"),
    reportInsights: db.collection<ReportInsightDoc>("reportInsights"),
  };
}
