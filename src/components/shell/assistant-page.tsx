"use client";

import { useSearchParams } from "next/navigation";
import { AssistantPanel } from "./assistant-panel";

/**
 * The whole assistant on its own page: the same questions, booking agent and quick booking. A
 * link can open it with a question already asked (?q=…), as "Ask about this report" does.
 */
export function AssistantFullPage() {
  const q = (useSearchParams().get("q") ?? "").slice(0, 500);
  return <AssistantPanel key={q} variant="page" initialQuestion={q} onClose={() => undefined} />;
}
