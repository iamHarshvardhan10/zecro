"use client";

import { Download, Loader2, XCircle } from "lucide-react";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { PublicInvoice } from "@/types/invoices";

import "../dashboard/modules/documents/editor/document.css";

const money = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);
const fmtDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const PAPER: Record<string, [number, number]> = { A4: [210, 297], Letter: [215.9, 279.4], Legal: [215.9, 355.6] };

/** An issued invoice as the client sees it: the document, what's due and how to pay. */
export function PublicInvoiceView() {
  const { token } = useParams<{ token: string }>();
  const preview = useSearchParams().get("preview") === "1";
  const [inv, setInv] = useState<PublicInvoice | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.publicInvoice(token, preview).then(
      (d) => !cancelled && setInv(d),
      (err) => !cancelled && setError(err instanceof Error ? err.message : "This invoice couldn’t be loaded"),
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
        </div>
      </main>
    );
  }
  if (!inv) {
    return (
      <main className="grid min-h-dvh place-items-center bg-surface">
        <Loader2 className="size-6 animate-spin text-ink-muted" />
      </main>
    );
  }

  const page = inv.document.page ?? { size: "A4", orientation: "portrait", margins: { top: 15, right: 15, bottom: 15, left: 15 } };
  const w = page.orientation === "landscape" ? (PAPER[page.size]?.[1] ?? 297) : (PAPER[page.size]?.[0] ?? 210);
  const bank = inv.seller.bank;
  const bankRows = bank
    ? ([
        ["Account name", bank.accountName],
        ["Bank", [bank.bankName, bank.branch].filter(Boolean).join(", ")],
        ["Account no.", bank.accountNumber],
        ["IFSC", bank.ifsc],
        ["UPI", bank.upiId],
      ].filter(([, v]) => v) as [string, string][])
    : [];
  const paid = inv.status === "paid";

  return (
    <main className="min-h-dvh bg-surface pb-12">
      {preview && <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">Preview: this is what your client sees.</div>}
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-xs text-ink-muted">{inv.seller.name} · Invoice {inv.number}</p>
            <p className="font-medium">{inv.title ?? `Invoice for ${inv.client}`}</p>
          </div>
          <Button variant="outline" size="sm" render={<a href={api.publicInvoicePdfUrl(token)} />}>
            <Download /> PDF
          </Button>
        </div>
      </header>

      <div className="mx-auto mt-4 grid max-w-5xl gap-4 px-4 lg:grid-cols-[1fr_18rem]">
        <div className="overflow-x-auto">
          <article
            className="doc mx-auto bg-white shadow-sm ring-1 ring-border"
            style={{ width: `${w}mm`, maxWidth: "100%", padding: `${page.margins.top}mm ${page.margins.right}mm ${page.margins.bottom}mm ${page.margins.left}mm` }}
          >
            {/* Sanitized on the server when the invoice was issued. */}
            {inv.document.header && <div dangerouslySetInnerHTML={{ __html: inv.document.header }} />}
            <div dangerouslySetInnerHTML={{ __html: inv.document.content }} />
          </article>
        </div>
        <aside className="grid content-start gap-3">
          <div className={`rounded-2xl p-4 ${paid ? "bg-brand-lime-soft" : inv.overdue ? "bg-red-50" : "bg-white"} shadow-sm`}>
            <p className="text-xs text-ink-muted">{paid ? "Paid in full" : inv.status === "cancelled" ? "Cancelled" : inv.overdue ? "Overdue" : "Amount due"}</p>
            <p className="text-2xl font-semibold tabular-nums">{money(paid ? inv.total : inv.balance)}</p>
            {!paid && inv.status !== "cancelled" && <p className="text-sm text-ink-muted">Due by {fmtDate(inv.dueDate)}</p>}
          </div>
          {!paid && inv.status !== "cancelled" && bankRows.length > 0 && (
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="mb-2 text-sm font-medium">How to pay</p>
              <dl className="grid gap-1 text-sm">
                {bankRows.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-ink-muted">{k}</dt>
                    <dd className="font-medium break-all">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-ink-muted">Please quote {inv.number} with your payment.</p>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
