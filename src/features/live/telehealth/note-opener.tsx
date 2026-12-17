"use client";

import { useEffect, useState } from "react";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/live/client";
import type { AppointmentDto } from "@/lib/live/types";
import { NoteSheet } from "../care-sheets";

/** The usual note editor for a visit, fetched when asked for so it opens with what is saved. */
export function NoteOpener({
  clientId,
  visitId,
  onClose,
  onSaved,
}: {
  clientId: string;
  visitId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [visit, setVisit] = useState<AppointmentDto | null>(null);
  useEffect(() => {
    let live = true;
    api<{ client: { appointments: AppointmentDto[] } }>(`/api/care/patients/${clientId}`)
      .then(({ client }) => {
        if (!live) return;
        const found = client.appointments.find((x) => x.id === visitId);
        if (found) setVisit(found);
        else {
          toast("That visit's note couldn't be opened.", { tone: "error" });
          onClose();
        }
      })
      .catch(() => {
        toast("That visit's note couldn't be opened.", { tone: "error" });
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one fetch per visit
  }, [clientId, visitId]);
  return visit ? <NoteSheet visit={visit} onClose={onClose} onSaved={onSaved} /> : null;
}
