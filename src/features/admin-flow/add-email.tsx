"use client";

import { Paperclip, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, inputClass } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import { DOCUMENT_MAX_BYTES, DOCUMENT_TYPES } from "@/lib/live/catalogue";
import { Pills } from "./intake-bits";

const base64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error(`${file.name} couldn't be read`));
    reader.readAsDataURL(file);
  });

/** Adds a referral email or fax that didn't come through the referrals address by itself. */
export function AddEmail({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [via, setVia] = useState("Email");
  const [form, setForm] = useState({ fromName: "", fromEmail: "", subject: "", body: "" });
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const pick = (list: FileList | null) => {
    const good = [...(list ?? [])].filter((f) => {
      const ok =
        (DOCUMENT_TYPES as readonly string[]).includes(f.type) && f.size <= DOCUMENT_MAX_BYTES;
      if (!ok)
        toast(`${f.name} can't be added`, {
          tone: "error",
          detail: "Use a PDF, Word document or photo under 5 MB.",
        });
      return ok;
    });
    setFiles((f) => [...f, ...good].slice(0, 8));
  };
  const save = async () => {
    setBusy(true);
    try {
      const sent = await Promise.all(
        files.map(async (f) => ({ name: f.name, mime: f.type, data: await base64(f) })),
      );
      const { id } = await api<{ id: string }>("/api/care/intake/email", {
        method: "POST",
        body: { ...form, via, files: sent },
      });
      router.push(`/care/referrals/email?id=${encodeURIComponent(id)}`);
      onClose();
    } catch (error) {
      toast(error instanceof Error ? error.message : "That didn't work", { tone: "error" });
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Add an email or fax"
      description="For a referral sent somewhere other than referrals@medisense.com.au. It is filled in for you to check."
      size="md"
      onRequestClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!form.body.trim() && !files.length}
            onClick={() => void save()}
          >
            Add to To check
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Pills
          label="How it came"
          options={[
            { id: "Email", label: "Email" },
            { id: "Fax", label: "Fax" },
          ]}
          value={via}
          onChange={setVia}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="From">
            <input className={inputClass} value={form.fromName} onChange={set("fromName")} />
          </Field>
          <Field label="Their email">
            <input
              type="email"
              className={inputClass}
              value={form.fromEmail}
              onChange={set("fromEmail")}
            />
          </Field>
        </div>
        <Field label="Subject">
          <input className={inputClass} value={form.subject} onChange={set("subject")} />
        </Field>
        <Field label="Message">
          <textarea
            rows={9}
            className={cn(inputClass, "h-auto py-2.5")}
            value={form.body}
            onChange={set("body")}
            placeholder="Paste the whole email, with the signature"
          />
        </Field>
        <div>
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-control border border-dashed border-border-strong px-4 text-small font-semibold text-ink-900 focus-within:shadow-focus hover:bg-sunken">
            <Paperclip className="size-4" aria-hidden="true" />
            Add letters
            <input
              type="file"
              multiple
              accept={DOCUMENT_TYPES.join(",")}
              className="sr-only"
              onChange={(e) => {
                pick(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <ul className="mt-2 space-y-1">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center gap-2 text-small">
                <span className="flex-1 truncate text-ink-900">{f.name}</span>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setFiles((x) => x.filter((_, j) => j !== i))}
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Dialog>
  );
}
