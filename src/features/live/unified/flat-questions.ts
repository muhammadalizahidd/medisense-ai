import {
  activeSections,
  assessAreas,
  bankOf,
  itemById,
  sectionItems,
  sectionProgress,
  sectionQuestions,
  selectedOf,
  visible,
  walk,
  type OtFlow,
  type Question,
} from "@/lib/live/ot-flow";
import { itemDone } from "@/lib/live/assess-items";

type Flow = Pick<OtFlow, "scenarios" | "answers" | "bank"> & Partial<Pick<OtFlow, "items">>;

/** What is open in the Assess step: an area, and one row in it ("" when all are closed). */
export type Spot = { area: string; row: string };

/** The two areas that aren't part of the question bank. */
export const OBSERVED = "observed";
export const SCORES = "scores";

/**
 * Every follow-up an answer opens, grouped by that answer and flattened. However deep the bank
 * nests them, the screen shows one level under the question.
 */
export function followUps(q: Question, f: Flow): { because: string; questions: Question[] }[] {
  return selectedOf(q, f.answers).flatMap((because) => {
    const questions: Question[] = [];
    walk(q.f?.[because] ?? [], f, (x) => questions.push(x));
    return questions.length ? [{ because, questions }] : [];
  });
}

/** The questions of an area; activities with a result have their own rows. */
export const rowsOf = (area: string, f: Flow) =>
  sectionQuestions(area).filter((q) => visible(q, f) && !itemById[q.id]);

const answered = (q: Question, f: Flow) => {
  const v = f.answers[q.id];
  return v !== undefined && v !== "" && !(Array.isArray(v) && !v.length);
};

/** How many answers a row still needs, its follow-ups included. Counts the way the areas do. */
export function leftIn(q: Question, f: Flow) {
  let left = 0;
  walk([q], f, (x) => {
    if (!answered(x, f)) left += 1;
  });
  return left;
}

/** The first row in an area that still needs an answer, or its first row. */
export function openRow(area: string, f: Flow): { id: string; t: string } | undefined {
  const items = sectionItems(area);
  const todo = items.find((i) => !itemDone(f.items?.[i.id]) && !f.answers[i.id]);
  if (todo) return { id: todo.id, t: todo.name };
  const rows = rowsOf(area, f);
  if (items[0] && !rows.length) return { id: items[0].id, t: items[0].name };
  const textOnly = rows.every((q) => q.type === "text");
  return rows.find((q) => (textOnly || q.type !== "text") && leftIn(q, f) > 0) ?? rows[0];
}

export const unfinishedAreas = (f: Flow) =>
  assessAreas(f).filter((id) => {
    const p = sectionProgress(id, f);
    return p.done < p.total;
  });

/** Where assessing starts: the first unanswered question, or the top when all are answered. */
export function firstSpot(f: Flow): Spot {
  const area = unfinishedAreas(f)[0] ?? assessAreas(f)[0] ?? bankOf(f).coreId;
  return { area, row: openRow(area, f)?.id ?? "" };
}

/** The area and row an anchor names, for links from the signing checks and the side column. */
export function spotFor(anchor: string, f: Flow): Spot | null {
  if (anchor === "fi-observed") return { area: OBSERVED, row: "" };
  if (anchor === "fi-tools") return { area: SCORES, row: "" };
  if (anchor.startsWith("sec-")) {
    const area = anchor.slice(4);
    return { area, row: openRow(area, f)?.id ?? "" };
  }
  if (anchor.startsWith("q-")) {
    const row = anchor.slice(2);
    const area = activeSections(f).find(
      (id) =>
        sectionItems(id).some((i) => i.id === row) ||
        sectionQuestions(id).some((q) => q.id === row),
    );
    return area ? { area, row } : null;
  }
  return null;
}
