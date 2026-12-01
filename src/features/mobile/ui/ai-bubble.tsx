"use client";

import { useRef, useState, type PointerEvent } from "react";
import { cn } from "@/lib/cn";

/**
 * The way into an app's AI assistant: a small bubble that can be dragged anywhere on the device.
 * It starts bottom left, above the tab bar, and is drawn in the theme's accent (pink in Medisense,
 * green in Green). Sheets and screens cover it. Render it only while AI is on.
 */
export function AiBubble({ label, onOpen }: { label: string; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  // Where it was dropped, in the device's own pixels; null until it is first moved.
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{
    px: number;
    py: number;
    x: number;
    y: number;
    scale: number;
    moved: boolean;
  } | null>(null);
  const dragged = useRef(false);

  function onPointerDown(e: PointerEvent<HTMLButtonElement>) {
    const el = e.currentTarget;
    const box = el.offsetParent;
    if (!(box instanceof HTMLElement)) return;
    el.setPointerCapture(e.pointerId);
    // The device may be zoomed to fit the window, so pointer moves are scaled back to its pixels.
    const scale = box.getBoundingClientRect().width / box.offsetWidth || 1;
    drag.current = {
      px: e.clientX,
      py: e.clientY,
      x: el.offsetLeft,
      y: el.offsetTop,
      scale,
      moved: false,
    };
    dragged.current = false;
  }

  function onPointerMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    const el = ref.current;
    const box = el?.offsetParent;
    if (!d || !el || !(box instanceof HTMLElement)) return;
    const dx = (e.clientX - d.px) / d.scale;
    const dy = (e.clientY - d.py) / d.scale;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    const edge = 8;
    setPos({
      x: Math.min(Math.max(d.x + dx, edge), box.clientWidth - el.offsetWidth - edge),
      y: Math.min(Math.max(d.y + dy, edge + 36), box.clientHeight - el.offsetHeight - edge),
    });
  }

  function onPointerUp() {
    dragged.current = drag.current?.moved ?? false;
    drag.current = null;
  }

  return (
    <button
      ref={ref}
      type="button"
      data-ai-only
      data-ai-bubble
      aria-label={`${label}. Drag to move.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={() => {
        // A drag ends with a click; only a tap opens the assistant.
        if (dragged.current) {
          dragged.current = false;
          return;
        }
        onOpen();
      }}
      style={pos ? { left: pos.x, top: pos.y } : undefined}
      className={cn(
        "absolute z-20 flex size-14 cursor-grab touch-none items-center justify-center rounded-full bg-accent-fill text-app-body font-extrabold tracking-tight text-on-accent shadow-overlay ring-4 ring-surface select-none hover:bg-accent-fill-hover active:cursor-grabbing",
        !pos && "bottom-28 left-4",
      )}
    >
      AI
    </button>
  );
}
