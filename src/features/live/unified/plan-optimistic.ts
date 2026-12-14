import {
  blankGas,
  type GasText,
  type GoalDto,
  type InterventionDto,
  type PlanFullDto,
  type PlanOtDto,
} from "@/lib/live/tplan";

/**
 * What a plan action will change, applied to the plan on screen straight away so a tap shows at
 * once. The server's answer replaces it; anything this doesn't know (sign, move, booking) simply
 * waits for that answer.
 */
type Body = Record<string, unknown>;

const isObj = (v: unknown): v is Body => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);

const headerKeys = [
  "rationale",
  "priorities",
  "setting",
  "startDate",
  "reviewDate",
  "expectedEnd",
  "informed",
  "informedNotes",
  "frequency",
  "duration",
  "noAssessmentReason",
] as const;

function blankGoal(id: string, g: Body): GoalDto {
  return {
    id,
    title: str(g.title),
    description: str(g.description),
    category: str(g.category),
    ownership: str(g.ownership),
    priority: str(g.priority),
    horizon: str(g.horizon),
    horizonReason: str(g.horizonReason),
    type: str(g.type),
    direction: str(g.direction),
    baseline: str(g.baseline),
    target: str(g.target),
    current: "",
    unit: str(g.unit),
    instrument: str(g.instrument),
    context: str(g.context),
    reviewFrequency: str(g.reviewFrequency),
    targetDate: str(g.targetDate),
    state: "Not Started",
    holdReason: "",
    barriers: [],
    closure: null,
    achievedBy: null,
    interpretation: "",
    points: [],
    share: null,
    shared: false,
    gas: blankGas(),
    timeframe: "",
    sourceItem: "",
  };
}

function goalFields(g: GoalDto, b: Body): GoalDto {
  const out = { ...g };
  for (const k of [
    "title",
    "description",
    "baseline",
    "target",
    "unit",
    "priority",
    "category",
    "context",
    "sourceItem",
  ] as const)
    if (typeof b[k] === "string") out[k] = b[k];
  return out;
}

export function applyPlanAction(p: PlanFullDto, body: unknown): PlanFullDto {
  if (!isObj(body)) return p;
  switch (body.type) {
    case "header": {
      const next = { ...p };
      for (const k of headerKeys) if (typeof body[k] === "string") next[k] = body[k];
      if (typeof body.riskAcknowledged === "boolean") next.riskAcknowledged = body.riskAcknowledged;
      return next;
    }
    case "ot-plan": {
      const ot: PlanOtDto = { ...p.ot };
      if (body.sessions === null || typeof body.sessions === "number") ot.sessions = body.sessions;
      if (body.minutes === null || typeof body.minutes === "number") ot.minutes = body.minutes;
      if (typeof body.interval === "string") ot.interval = body.interval;
      if (Array.isArray(body.days)) ot.days = body.days.filter((x) => typeof x === "number");
      if (typeof body.time === "string") ot.time = body.time;
      if (Array.isArray(body.deliveredBy)) ot.deliveredBy = body.deliveredBy.map((x) => str(x));
      if (Array.isArray(body.homeProgram)) ot.homeProgram = body.homeProgram.map((x) => str(x));
      if (typeof body.notes === "string") ot.notes = body.notes;
      if (Array.isArray(body.actions))
        ot.actions = body.actions.filter(isObj).map((x) => ({
          id: str(x.id),
          text: str(x.text),
          owner: str(x.owner),
          ...(x.due ? { due: str(x.due) } : {}),
        }));
      return { ...p, ot };
    }
    case "goal": {
      if (!isObj(body.goal)) return p;
      const g = body.goal;
      const id = str(g.id);
      if (!id) return p;
      const existing = p.goals.find((x) => x.id === id);
      return existing
        ? { ...p, goals: p.goals.map((x) => (x.id === id ? goalFields(x, g) : x)) }
        : { ...p, goals: [...p.goals, blankGoal(id, g)] };
    }
    case "goal-gas": {
      const id = str(body.goalId);
      return {
        ...p,
        goals: p.goals.map((g) =>
          g.id === id
            ? {
                ...g,
                gas: isObj(body.gas) ? { ...g.gas, ...(body.gas as Partial<GasText>) } : g.gas,
                timeframe: str(body.timeframe, g.timeframe),
              }
            : g,
        ),
      };
    }
    case "goal-remove": {
      const id = str(body.goalId);
      return {
        ...p,
        goals: p.goals.filter((g) => g.id !== id),
        interventions: p.interventions
          .map((i) => ({ ...i, goalIds: i.goalIds.filter((x) => x !== id) }))
          .filter((i) => i.goalIds.length),
      };
    }
    case "intervention": {
      if (!isObj(body.intervention)) return p;
      const x = body.intervention;
      const name = str(x.name);
      const goalIds = Array.isArray(x.goalIds) ? x.goalIds.map((y) => str(y)) : [];
      const id = str(x.id);
      const at = p.interventions.findIndex((i) => (id ? i.id === id : i.name === name));
      if (at >= 0)
        return {
          ...p,
          interventions: p.interventions.map((i, n) => (n === at ? { ...i, goalIds } : i)),
        };
      const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);
      const added: InterventionDto = {
        id: `pending-${name}`,
        name,
        goalIds,
        rationale: str(x.rationale),
        mode: str(x.mode, "In person"),
        sessionsPerWeek: num(x.sessionsPerWeek, 1),
        minutes: num(x.minutes, 60),
        weeks: num(x.weeks, 6),
        dosage: {
          sets: "",
          reps: "",
          distance: "",
          time: "",
          resistance: "",
          assistance: "",
          prompts: "",
        },
        home: null,
        precautions: str(x.precautions),
        stopCriteria: str(x.stopCriteria),
        status: str(x.status, "Planned"),
      };
      return { ...p, interventions: [...p.interventions, added] };
    }
    case "intervention-remove": {
      const id = str(body.id);
      return { ...p, interventions: p.interventions.filter((i) => i.id !== id) };
    }
    default:
      return p;
  }
}
