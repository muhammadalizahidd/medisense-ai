"use client";

import { Thermometer } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Loaded only when opened: it brings the whole staff workflow with it. */
export const UnwellDialog = dynamic(() => import("./unwell").then((m) => m.UnwellDialog), {
  ssr: false,
});

export function UnwellButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Thermometer className="size-4 text-over" aria-hidden="true" /> I&apos;m unwell today
      </Button>
      {open && <UnwellDialog onClose={() => setOpen(false)} />}
    </>
  );
}
