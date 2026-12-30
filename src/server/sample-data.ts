import "server-only";

/**
 * Whether the made-up starting records may be created. Off unless a presenter asks for them: they
 * attach themselves to whoever is on file, so on a working system they would put invented visits,
 * invoices and tasks beside real patients.
 */
export const loadsSamples = () => process.env.SAMPLE_DATA === "on";
