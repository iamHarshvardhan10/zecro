"use client";

import { Loader2, Send } from "lucide-react";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { ProposalDetail } from "@/types/proposals";

import { Banner } from "../inventory/shared";
import { errorMessage, fmtDate, inr } from "./proposalOptions";

const splitEmails = (s: string) => s.split(/[\s,;]+/).map((e) => e.trim()).filter(Boolean);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- Send ----------

export function SendProposalDialog({
  proposal,
  defaultMessage,
  onOpenChange,
  onDone,
}: {
  proposal: ProposalDetail | null;
  defaultMessage: string | null;
  onOpenChange: (o: boolean) => void;
  onDone: (p: ProposalDetail, message: string, delivered: boolean) => void;
}) {
  return (
    <Dialog open={!!proposal} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">{proposal && <SendForm proposal={proposal} defaultMessage={defaultMessage} onOpenChange={onOpenChange} onDone={onDone} />}</DialogContent>
    </Dialog>
  );
}

function SendForm({
  proposal: p,
  defaultMessage,
  onOpenChange,
  onDone,
}: {
  proposal: ProposalDetail;
  defaultMessage: string | null;
  onOpenChange: (o: boolean) => void;
  onDone: (p: ProposalDetail, message: string, delivered: boolean) => void;
}) {
  const session = useSession();
  const first = p.recipientName?.split(" ")[0];
  const resend = p.versions.some((v) => v.sentAt);
  const [to, setTo] = useState(p.recipientEmail ?? "");
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState(`Proposal ${p.number}${p.version > 1 ? ` (revised)` : ""}: ${p.title} · ${session.organization.name}`);
  const [message, setMessage] = useState(
    defaultMessage ??
      `${first ? `Dear ${first},` : "Hello,"}\n\n${
        p.version > 1 ? "As discussed, please find our revised proposal" : "Thank you for the opportunity. Please find our proposal"
      } for ${p.title} attached. You can read it and accept it online using the button below.\n\nHappy to answer any questions.\n\nRegards,\n${session.user.name}\n${session.organization.name}`,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async () => {
    const toList = splitEmails(to);
    const ccList = splitEmails(cc);
    if (!toList.length) return setError("Enter the client’s email");
    const bad = [...toList, ...ccList].find((e) => !EMAIL.test(e));
    if (bad) return setError(`“${bad}” isn’t a valid email address`);
    setPending(true);
    setError(null);
    try {
      const r = await api.sendProposal(p.id, { to: toList, cc: ccList, subject: subject.trim() || null, message: message.trim() });
      onDone(r.proposal, r.message, r.delivered);
      if (r.delivered) onOpenChange(false);
      else {
        setError(r.message);
        setPending(false);
      }
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>
          {resend && p.version === p.versions.find((v) => v.sentAt)?.version ? "Send again" : `Send ${p.number}${p.version > 1 ? ` v${p.version}` : ""}`}
        </DialogTitle>
        <DialogDescription>
          {inr(p.value)} · valid until {fmtDate(p.validUntil)}. The client gets the PDF and a link to read it and accept or decline online. Replies come to you.
        </DialogDescription>
      </DialogHeader>
      <FormField id="ps-to" label="To">
        <Input id="ps-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="client@company.com" />
      </FormField>
      <FormField id="ps-cc" label="Cc (optional)">
        <Input id="ps-cc" value={cc} onChange={(e) => setCc(e.target.value)} />
      </FormField>
      <FormField id="ps-subject" label="Subject">
        <Input id="ps-subject" value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />
      </FormField>
      <FormField id="ps-msg" label="Message">
        <Textarea id="ps-msg" rows={8} value={message} maxLength={5000} onChange={(e) => setMessage(e.target.value)} />
      </FormField>
      {error && <Banner tone="error">{error}</Banner>}
      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Send />} Send
        </Button>
      </DialogFooter>
    </div>
  );
}

// ---------- Answer recorded by the team ----------

export function OutcomeDialog({
  state,
  onOpenChange,
  onDone,
}: {
  state: { proposal: ProposalDetail; outcome: "accepted" | "declined" } | null;
  onOpenChange: (o: boolean) => void;
  onDone: (p: ProposalDetail) => void;
}) {
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const accepted = state?.outcome === "accepted";
  return (
    <Dialog open={!!state} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {state && (
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setPending(true);
              setError(null);
              try {
                onDone(
                  await api.recordProposalOutcome(state.proposal.id, {
                    outcome: state.outcome,
                    name: accepted ? name.trim() || null : null,
                    reason: accepted ? null : reason.trim() || null,
                  }),
                );
                setName("");
                setReason("");
                onOpenChange(false);
              } catch (err) {
                setError(errorMessage(err));
              } finally {
                setPending(false);
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>{accepted ? "Record acceptance" : "Record decline"}</DialogTitle>
              <DialogDescription>
                {accepted
                  ? "The client said yes by email, phone or in person. The deal is marked won."
                  : "The client said no outside the link. You can revise and send again later."}
              </DialogDescription>
            </DialogHeader>
            {accepted ? (
              <FormField id="po-name" label="Accepted by">
                <Input id="po-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder={state.proposal.recipientName ?? "Their name"} />
              </FormField>
            ) : (
              <FormField id="po-reason" label="Reason">
                <Textarea id="po-reason" rows={2} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
              </FormField>
            )}
            {error && <Banner tone="error">{error}</Banner>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" variant={accepted ? "default" : "destructive"} disabled={pending}>
                {pending && <Loader2 className="animate-spin" />}
                {accepted ? "Mark accepted" : "Mark declined"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
