/** The one rule every filter uses: nothing chosen means everything. */
export const fits = (chosen: readonly string[], value: string | null | undefined): boolean =>
  chosen.length === 0 || chosen.includes(value ?? "");

/** Adds a choice, or takes it away when it is already there. */
export const toggled = <T extends string>(chosen: readonly T[], value: T): T[] =>
  chosen.includes(value) ? chosen.filter((x) => x !== value) : [...chosen, value];
