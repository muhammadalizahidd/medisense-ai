/** Runs once when the server starts, so the AI key status is in the logs before the demo. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { checkAiKey } = await import("./lib/ai/engine");
  // Connect to the database now, so the first page doesn't pay for the handshake while it compiles.
  const { getDb } = await import("./server/db");
  void getDb().catch(() => undefined);
  await checkAiKey();
}
