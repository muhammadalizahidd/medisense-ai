"use client";

import { Loader2, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Fetches the recording first and plays it from memory, so a refusal (for example "play it once
 * the recording has ended") is shown in words instead of a silent player, and the audio can be
 * skipped through even though the stored file has no length in its header.
 */
export function AudioPlayer({ src, label = "Play" }: { src: string; label?: string }) {
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "ready"; url: string }
    | { kind: "error"; message: string }
  >({ kind: "idle" });

  useEffect(
    () => () => {
      if (state.kind === "ready") URL.revokeObjectURL(state.url);
    },
    [state],
  );

  const load = async () => {
    setState({ kind: "loading" });
    try {
      const res = await fetch(src, { credentials: "same-origin" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "The recording could not be loaded.");
      }
      const blob = await res.blob();
      if (!blob.size) throw new Error("The recording is empty.");
      setState({ kind: "ready", url: URL.createObjectURL(blob) });
    } catch (e) {
      setState({
        kind: "error",
        message: e instanceof Error ? e.message : "The recording could not be loaded.",
      });
    }
  };

  if (state.kind === "ready")
    return (
      <audio controls autoPlay src={state.url} className="w-full">
        <track kind="captions" />
      </audio>
    );
  return (
    <div className="flex flex-col items-start gap-2">
      <Button size="sm" disabled={state.kind === "loading"} onClick={load}>
        {state.kind === "loading" ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Play className="size-3.5" aria-hidden="true" />
        )}{" "}
        {state.kind === "error" ? "Try again" : label}
      </Button>
      {state.kind === "error" && (
        <p role="alert" className="text-caption text-over">
          {state.message}
        </p>
      )}
    </div>
  );
}
