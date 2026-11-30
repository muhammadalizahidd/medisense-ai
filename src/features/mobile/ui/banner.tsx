"use client";

import { Avatar } from "@/components/ui/premium";
import type { MessageDto } from "@/lib/live/types";
import { Glyph } from "./icon";

/** A new message slides in at the top of the phone; tap to open the conversation. */
export function MessageBanner({
  message,
  onOpen,
  onDismiss,
}: {
  message: MessageDto;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="banner-in absolute inset-x-3 top-12 z-40" role="status">
      <div className="flex items-center gap-2 rounded-card bg-surface p-3 shadow-overlay ring-1 ring-border">
        <button
          type="button"
          onClick={onOpen}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
        >
          <Avatar name={message.senderName || "Therapist"} size={40} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-small font-semibold">{message.senderName}</span>
            <span className="block truncate text-body text-ink-700">{message.body}</span>
          </span>
        </button>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full text-ink-500 hover:bg-canvas"
        >
          <Glyph icon="close" size={18} />
        </button>
      </div>
    </div>
  );
}
