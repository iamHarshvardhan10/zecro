"use client";

import { CheckCircle2, Download, Loader2, XCircle } from "lucide-react";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { PublicProposal } from "@/types/proposals";

import "../dashboard/modules/documents/editor/document.css";

const money = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);
const fmtDate = (iso: string | null) =>
  iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "—";
const PAPER: Record<string, [number, number]> = { A4: [210, 297], Letter: [215.9, 279.4], Legal: [215.9, 355.6] };

/** The proposal as the client sees it: the document, then Accept / Decline. */
export function PublicProposalView() {
  const { token } = useParams<{ token: string }>();
  const preview = useSearchParams().get("preview") === "1";
  const [p, setP] = useState<PublicProposal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"accept" | "decline" | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.publicProposal(token, preview).then(
      (d) => !cancelled && setP(d),
      (err) => !cancelled && setError(err instanceof Error ? err.message : "This proposal couldn’t be loaded"),
    );
    return () => {
      cancelled = true;
    };
  }, [token, preview]);

  if (error) {
    return (
      <main className="grid min-h-dvh place-items-center bg-surface p-6">
        <div className="max-w-sm rounded-2xl bg-white p-6 text-center shadow-sm">
          <XCircle className="mx-auto size-8 text-ink-subtle" />
          <p className="mt-3 font-medium">{error}</p>
          <p className="mt-1 text-sm text-ink-muted">Check the link in your email, or ask the sender for a new one.</p>
        </div>
      </main>
    );
  }
  if (!p) {
    return (
      <main className="grid min-h-dvh place-items-center bg-surface">
        <Loader2 className="size-6 animate-spin text-ink-muted" />
      </main>
    );
  }

  const page = p.document.page;
  const [w] = page.orientation === "landscape" ? [PAPER[page.size]?.[1] ?? 297] : [PAPER[page.size]?.[0] ?? 210];
  const m = page.margins;
  const answerable = p.status === "sent" || p.status === "viewed";

  return (
    <main className="min-h-dvh bg-surface pb-32">
      {preview && <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">Preview: this is what your client sees. Your visit isn’t counted.</div>}
      <header className="sticky top-0 z-10 border-b border-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-xs text-ink-muted">
              {p.organization.name} · Proposal {p.number}
              {p.version > 1 ? ` (revised)` : ""}
            </p>
            <p className="truncate font-medium">{p.title}</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-xs text-ink-muted">Total incl. GST</p>
              <p className="font-semibold tabular-nums">{money(p.total)}</p>
            </div>
            <Button variant="outline" size="sm" render={<a href={api.publicProposalPdfUrl(token)} />}>
              <Download /> PDF
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto mt-4 max-w-5xl px-4">
        {p.status === "accepted" && (
          <Status tone="success" title={`Accepted${p.acceptedName ? ` by ${p.acceptedName}` : ""}`} text={`On ${fmtDate(p.respondedAt)}. Thank you! ${p.organization.name} will be in touch about next steps.`} />
        )}
        {p.status === "declined" && <Status tone="neutral" title="Declined" text={`${p.organization.name} has been told. Thank you for considering it.`} />}
        {p.status === "expired" && <Status tone="warning" title="This proposal has expired" text={`It was valid until ${fmtDate(p.validUntil)}. Ask ${p.organization.name} for an updated proposal.`} />}
      </div>

      {/* The page, laid out like the PDF; it scales down on small screens. */}
      <div className="mx-auto mt-4 w-full overflow-x-auto px-4">
        <article
          className="doc mx-auto bg-white shadow-sm ring-1 ring-border"
          style={{ width: `${w}mm`, maxWidth: "100%", padding: `${Math.min(m.top, 25)}mm ${m.right}mm ${Math.min(m.bottom, 25)}mm ${m.left}mm` }}
        >
          {/* Sanitized on the server whenever it is saved. */}
          {p.document.header && <div className="mb-6" dangerouslySetInnerHTML={{ __html: p.document.header.replace(/<span data-field="(page|numpages)"[^>]*>[^<]*<\/span>/g, "1") }} />}
          <div dangerouslySetInnerHTML={{ __html: p.document.content }} />
          {p.document.footer && <div className="mt-8 border-t border-border pt-3" dangerouslySetInnerHTML={{ __html: p.document.footer.replace(/<span data-field="(page|numpages)"[^>]*>[^<]*<\/span>/g, "1") }} />}
        </article>
      </div>

      {answerable && (
        <footer className="fixed inset-x-0 bottom-0 border-t border-border bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="text-sm text-ink-muted">
              {p.validUntil ? `Valid until ${fmtDate(p.validUntil)}. ` : ""}Ready to go ahead?
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setDialog("decline")} disabled={preview}>
                Decline
              </Button>
              <Button onClick={() => setDialog("accept")} disabled={preview}>
                <CheckCircle2 /> Accept proposal
              </Button>
            </div>
          </div>
        </footer>
      )}

      <AnswerDialog token={token} proposal={p} mode={dialog} onOpenChange={(o) => !o && setDialog(null)} onDone={setP} />
    </main>
  );
}

function Status({ tone, title, text }: { tone: "success" | "warning" | "neutral"; title: string; text: string }) {
  const tones = { success: "bg-brand-lime-soft text-[#55700a]", warning: "bg-amber-50 text-amber-900", neutral: "bg-white text-ink" };
  return (
    <div className={`rounded-2xl px-5 py-4 ${tones[tone]}`}>
      <p className="font-medium">{title}</p>
      <p className="text-sm opacity-80">{text}</p>
    </div>
  );
}

function AnswerDialog({
  token,
  proposal: p,
  mode,
  onOpenChange,
  onDone,
}: {
  token: string;
  proposal: PublicProposal;
  mode: "accept" | "decline" | null;
  onOpenChange: (o: boolean) => void;
  onDone: (p: PublicProposal) => void;
}) {
  const [name, setName] = useState(p.recipientName ?? "");
  const [email, setEmail] = useState("");
  const [agree, setAgree] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async () => {
    setError(null);
    if (mode === "accept") {
      if (name.trim().length < 2) return setError("Type your full name to sign");
      if (!agree) return setError("Tick the box to confirm");
    }
    setPending(true);
    try {
      onDone(
        mode === "accept"
          ? await api.acceptPublicProposal(token, { name: name.trim(), email: email.trim() || null, agree: true })
          : await api.declinePublicProposal(token, reason.trim() || null),
      );
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={!!mode} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "accept" ? "Accept the proposal" : "Decline the proposal"}</DialogTitle>
          <DialogDescription>
            {mode === "accept"
              ? `${p.title} · ${money(p.total)} incl. GST, from ${p.organization.name}.`
              : `Let ${p.organization.name} know it’s not a go. A reason helps them, but it’s optional.`}
          </DialogDescription>
        </DialogHeader>
        {mode === "accept" ? (
          <div className="grid gap-3">
            <label className="grid gap-1 text-sm">
              <span className="text-xs text-ink-muted">Your full name (your signature)</span>
              <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoFocus />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-xs text-ink-muted">Your email (optional)</span>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {name.trim().length >= 2 && <p className="rounded-xl bg-surface px-4 py-3 text-2xl italic text-ink [font-family:'Brush_Script_MT','Segoe_Script',cursive]">{name.trim()}</p>}
            <label className="flex items-start gap-2 text-sm">
              <Checkbox checked={agree} onCheckedChange={(v) => setAgree(!!v)} className="mt-0.5" />
              <span>
                I accept this proposal on behalf of {p.company ?? "my organization"}, with the scope, pricing and terms it sets out.
              </span>
            </label>
          </div>
        ) : (
          <Textarea rows={3} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Budget, timing, went another way…" />
        )}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant={mode === "accept" ? "default" : "destructive"} onClick={() => void submit()} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {mode === "accept" ? "Accept & sign" : "Decline"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
