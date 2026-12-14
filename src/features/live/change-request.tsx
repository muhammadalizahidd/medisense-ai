"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/live/client";
import { TextArea } from "./form-bits";

/** The therapist asks scheduling to move one of their visits; the visit stays as booked. */
export function ChangeRequestSheet({
  appointmentId,
  title,
  description,
  onClose,
  onDone,
}: {
  appointmentId: string;
  title: string;
  description: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      title={title}
      description={description}
      onClose={onClose}
      size="sm"
      above
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={note.trim().length < 5}
            onClick={async () => {
              setBusy(true);
              try {
                await api("/api/care/schedule/mine", { body: { appointmentId, note } });
                toast("Sent to scheduling", {
                  tone: "success",
                  detail: "The visit stays as booked until they change it.",
                });
                onDone();
              } catch (err) {
                toast("Couldn't send", {
                  tone: "error",
                  detail: err instanceof Error ? err.message : "",
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            Send to scheduling
          </Button>
        </>
      }
    >
      <TextArea
        label="What needs to change?"
        required
        rows={3}
        value={note}
        onChange={setNote}
        placeholder="For example, I'm at a school assessment until 11; could this move to the afternoon?"
      />
    </Sheet>
  );
}
