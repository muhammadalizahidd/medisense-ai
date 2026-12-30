"use client";

import { FileText, Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import type { PortalDto } from "@/lib/live/portal";
import { relativeTime, shortDate } from "@/lib/live/time";
import { Empty } from "@/features/admin-flow/ui";
import { UploadForm, type Run } from "./portal-forms";
import { IconTile, ListPanel, statusTone } from "./portal-kit";

/** Opens a shared document to read here, and marks it read. */
export function DocumentLink({ doc, run }: { doc: PortalDto["documents"][number]; run: Run }) {
  const [open, setOpen] = useState(false);
  if (doc.parts.length === 0) return null;
  return (
    <>
      <Button size="sm" className="h-11 flex-none md:h-9" onClick={() => setOpen(true)}>
        Open <span className="sr-only">{doc.title}</span>
      </Button>
      {open && (
        <Sheet
          title={doc.kind === "Summary" ? "Visit summary" : doc.title}
          description={["Shared", doc.date && shortDate(doc.date), doc.version]
            .filter(Boolean)
            .join(" · ")}
          onClose={() => {
            setOpen(false);
            // Marked on closing: a document that is no longer new leaves the Home list.
            if (doc.unread) void run({ type: "read", id: doc.id });
          }}
        >
          <DocumentText parts={doc.parts} />
          <p className="mt-6 border-t border-border pt-4 text-small text-ink-700">
            This is the version your clinician shared. If something looks wrong, send them a
            message.
          </p>
        </Sheet>
      )}
    </>
  );
}

/** The words of a shared document, for the website and the phone app. */
export function DocumentText({ parts }: { parts: PortalDto["documents"][number]["parts"] }) {
  return (
    <div className="space-y-5">
      {parts.map((p, i) => (
        <section key={i}>
          {p.title && <h3 className="text-section font-semibold text-ink-900">{p.title}</h3>}
          <p className="mt-1 max-w-prose text-body whitespace-pre-line text-ink-700">{p.text}</p>
        </section>
      ))}
    </div>
  );
}

/** What the care team shared, beside what the patient sent. */
export function DocumentsView({ d, run }: { d: PortalDto; run: Run }) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      {d.documents.length === 0 ? (
        <Empty>Letters and reports appear here once the care team shares them.</Empty>
      ) : (
        <ListPanel title="Shared with you" count={d.documents.length}>
          <ul className="divide-y divide-border">
            {d.documents.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center gap-3.5 px-5 py-3.5">
                <IconTile icon={FileText} />
                <span className="min-w-48 flex-1">
                  <b className="block text-body text-ink-900">{doc.title}</b>
                  <span className="text-small text-ink-500">
                    {[doc.kind, doc.date && shortDate(doc.date), doc.version]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                {doc.unread && <Tag tone="available">New</Tag>}
                <DocumentLink doc={doc} run={run} />
              </li>
            ))}
          </ul>
        </ListPanel>
      )}
      <ListPanel title="Sent by you" count={d.uploads.length}>
        {d.uploads.length === 0 ? (
          <p className="px-5 py-4 text-body text-ink-700">
            Letters from your GP, plans or photos you send us appear here.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {[...d.uploads].reverse().map((u, i) => (
              <li key={i} className="flex items-center gap-3.5 px-5 py-3.5">
                <IconTile icon={Upload} />
                <span className="min-w-0 flex-1">
                  <b className="block text-body break-words text-ink-900">{u.name}</b>
                  <span className="text-small text-ink-500">
                    {u.category} · {relativeTime(u.at)}
                  </span>
                </span>
                <Tag tone={statusTone(u.status)}>{u.status}</Tag>
              </li>
            ))}
          </ul>
        )}
      </ListPanel>
    </div>
  );
}

/** The button that opens the upload form. */
export function SendDocument({ who, reload }: { who: string | null; reload: () => void }) {
  const [sending, setSending] = useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setSending(true)}>
        <Upload className="size-4" aria-hidden="true" />
        Send a document
      </Button>
      {sending && (
        <Sheet title="Send a document" onClose={() => setSending(false)} size="sm">
          <UploadForm
            who={who}
            onDone={() => {
              setSending(false);
              reload();
            }}
          />
        </Sheet>
      )}
    </>
  );
}
