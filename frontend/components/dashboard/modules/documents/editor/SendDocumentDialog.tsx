"use client";

import { CircleAlert, Loader2, Send } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/hooks/useSession";
import { ApiError, api } from "@/lib/api";
import type { DocumentCategory, DocumentSendResult } from "@/types/documents";

import { defaultEmail, errorMessage } from "../documentOptions";

type SendDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  title: string;
  category: DocumentCategory;
  /** Fields still blank in the document. */
  unfilled: number;
  /** Saves pending edits first, so the email has the latest version. */
  beforeSend: () => Promise<void>;
  onSent: (result: DocumentSendResult) => void;
};

export function SendDocumentDialog(props: SendDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        {props.open && <SendForm {...props} />}
      </DialogContent>
    </Dialog>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const splitEmails = (value: string) =>
  value
    .split(/[\s,;]+/)
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);

function SendForm({ onOpenChange, documentId, title, category, unfilled, beforeSend, onSent }: SendDialogProps) {
  const session = useSession();
  const defaults = defaultEmail(category, title, session.user.name, session.organization.name);
  const [to, setTo] = useState("");
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState(defaults.subject);
  const [message, setMessage] = useState(defaults.message);
  const [pdf, setPdf] = useState(true);
  const [docx, setDocx] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const toList = splitEmails(to);
    const ccList = splitEmails(cc);
    const next: Record<string, string> = {};
    if (!toList.length) next.to = "Add at least one email address";
    else if (toList.some((a) => !EMAIL.test(a))) next.to = `Check this address: ${toList.find((a) => !EMAIL.test(a))}`;
    if (ccList.some((a) => !EMAIL.test(a))) next.cc = `Check this address: ${ccList.find((a) => !EMAIL.test(a))}`;
    if (!subject.trim()) next.subject = "Write a subject";
    if (!message.trim()) next.message = "Write a message";
    if (!pdf && !docx) next.formats = "Attach at least one file";
    setErrors(next);
    if (Object.keys(next).length) return;

    setPending(true);
    setFormError(null);
    try {
      await beforeSend();
      const result = await api.sendDocument(documentId, {
        to: toList,
        cc: ccList,
        subject: subject.trim(),
        message: message.trim(),
        formats: [...(pdf ? (["pdf"] as const) : []), ...(docx ? (["docx"] as const) : [])],
      });
      onSent(result);
      if (result.delivered) onOpenChange(false);
      else setFormError(result.message);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        setErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k.split(".")[0], v])));
      } else setFormError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Email “{title}”</DialogTitle>
        <DialogDescription>
          Sent from {session.organization.name}; replies come back to you ({session.user.email}).
        </DialogDescription>
      </DialogHeader>

      {unfilled > 0 && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {unfilled === 1 ? "1 field is" : `${unfilled} fields are`} still blank and will show as [placeholders] in the
          files. Fill them in first unless that’s intended.
        </p>
      )}

      <FormField id="send-to" label="To" hint="Separate several addresses with commas" error={errors.to}>
        <Input
          id="send-to"
          autoFocus
          type="text"
          inputMode="email"
          autoComplete="email"
          placeholder="client@company.com"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </FormField>
      <FormField id="send-cc" label="Cc (optional)" error={errors.cc}>
        <Input id="send-cc" type="text" inputMode="email" value={cc} onChange={(e) => setCc(e.target.value)} />
      </FormField>
      <FormField id="send-subject" label="Subject" error={errors.subject}>
        <Input id="send-subject" value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />
      </FormField>
      <FormField id="send-message" label="Message" error={errors.message}>
        <Textarea id="send-message" rows={8} value={message} maxLength={5000} onChange={(e) => setMessage(e.target.value)} />
      </FormField>

      <div className="grid gap-1.5">
        <p className="text-xs text-ink-muted">Attach</p>
        <div className="flex gap-5">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={pdf} onCheckedChange={(v) => setPdf(Boolean(v))} /> PDF
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={docx} onCheckedChange={(v) => setDocx(Boolean(v))} /> Word (.docx)
          </label>
        </div>
        {errors.formats && <p className="text-xs text-red-600">{errors.formats}</p>}
      </div>

      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {formError}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Send />}
          {pending ? "Preparing files…" : "Send"}
        </Button>
      </DialogFooter>
    </form>
  );
}
