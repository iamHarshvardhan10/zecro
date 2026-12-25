"use client";

import { AlertTriangle, IndianRupee, Receipt, TrendingUp, Wallet } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { Button } from "@/components/ui/button";
import { useApiData } from "@/hooks/useApiData";
import { useLinkParam } from "@/hooks/useLinkParam";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { InvoiceDetail } from "@/types/invoices";

import { Banner } from "../inventory/shared";
import { ClientsTab } from "./ClientsTab";
import { CreditNoteDialog, FromProposalDialog, PaymentDialog, SendInvoiceDialog } from "./InvoiceDialogs";
import { InvoiceEditor } from "./InvoiceEditor";
import { InvoiceSettingsTab } from "./InvoiceSettingsTab";
import { InvoiceSheet } from "./InvoiceSheet";
import { InvoicesTab } from "./InvoicesTab";
import { RecurringTab } from "./RecurringTab";
import { inrShort } from "./invoiceOptions";

type Tab = "invoices" | "clients" | "recurring" | "settings";
const load = () => Promise.all([api.invoices(), api.invoiceSettings()]);

export function InvoicesView() {
  const router = useRouter();
  const params = useSearchParams();
  const canView = usePermission("invoices.view");
  const canManage = usePermission("invoices.view", "invoices.manage");
  const { data, error, reload } = useApiData(load);

  const tab: Tab = (["clients", "recurring", "settings"] as Tab[]).includes(params.get("tab") as Tab) ? (params.get("tab") as Tab) : "invoices";
  const setTab = (t: Tab) => router.replace(t === "invoices" ? "/dashboard/invoices" : `/dashboard/invoices?tab=${t}`);

  const [openId, setOpenId] = useLinkParam("invoice");
  const [version, setVersion] = useState(0);
  const [editor, setEditor] = useState<{ invoice: InvoiceDetail | null; clientId?: string | null } | null>(
    params.get("new") && canManage ? { invoice: null, clientId: params.get("client") } : null,
  );
  const [sending, setSending] = useState<InvoiceDetail | null>(null);
  const [paying, setPaying] = useState<InvoiceDetail | null>(null);
  const [crediting, setCrediting] = useState<InvoiceDetail | null>(null);
  const [fromProposal, setFromProposal] = useState<{ id: string; number: string; title: string; value: number; invoiced?: number } | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "warning"; text: string } | null>(null);

  // ?fromProposal=<id> (from an accepted proposal): pick how much to invoice.
  const fromProposalId = params.get("fromProposal");
  useEffect(() => {
    if (!fromProposalId || !canManage) return;
    let cancelled = false;
    api.invoiceOptions().then((o) => {
      const p = o.proposals.find((x) => x.id === fromProposalId);
      if (!cancelled && p) setFromProposal(p);
    }, () => {});
    return () => {
      cancelled = true;
    };
  }, [fromProposalId, canManage]);

  const refresh = (msg?: string, tone: "success" | "warning" = "success") => {
    reload();
    setVersion((v) => v + 1);
    if (msg) setNotice({ tone, text: msg });
  };

  if (!canView) {
    return (
      <>
        <PageHeader title="Invoices" />
        <div className="rounded-2xl border border-border bg-white">
          <EmptyState icon={Receipt} title="You don’t have access to invoices" description="Ask an admin for Invoices access in Settings → Roles." />
        </div>
      </>
    );
  }

  const [list, settingsResponse] = data ?? [null, null];
  const s = list?.stats;
  const states = settingsResponse?.states ?? [];

  return (
    <>
      <PageHeader title="Invoices" description="GST tax invoices to clients: send one or many at once, record payments, follow up overdue ones." />
      {error && <Banner tone="error">{error}</Banner>}
      {settingsResponse && !settingsResponse.settings.ready && canManage && (
        <Banner tone="warning" className="justify-between">
          <span>Add your GSTIN, state and bank details before issuing invoices.</span>
          <Button size="sm" variant="outline" className="bg-white" onClick={() => setTab("settings")}>
            Invoice settings
          </Button>
        </Banner>
      )}
      {s && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Outstanding" value={inrShort(s.outstanding)} icon={Wallet} accent="blue" hint="issued, not yet paid" />
          <StatCard label="Overdue" value={inrShort(s.overdue)} icon={AlertTriangle} accent="purple" hint={`${s.overdueCount} invoice${s.overdueCount === 1 ? "" : "s"}`} />
          <StatCard label="Received this month" value={inrShort(s.receivedThisMonth)} icon={IndianRupee} accent="lime" hint="incl. TDS" />
          <StatCard label="Invoiced this FY" value={inrShort(s.invoicedThisFy)} icon={TrendingUp} accent="purple" hint={`${s.drafts} draft${s.drafts === 1 ? "" : "s"} waiting`} />
        </div>
      )}

      <FilterTabs<Tab>
        value={tab}
        onChange={setTab}
        className="self-start"
        options={[
          { value: "invoices", label: "Invoices" },
          { value: "clients", label: "Clients & statements" },
          { value: "recurring", label: "Recurring" },
          { value: "settings", label: "Settings" },
        ]}
      />
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}

      {tab === "invoices" && (
        <InvoicesTab data={list} canManage={canManage} onOpen={setOpenId} onNew={() => setEditor({ invoice: null })} onChanged={(m) => refresh(m)} />
      )}
      {tab === "clients" && <ClientsTab canManage={canManage} initialClientId={params.get("client")} onOpenInvoice={setOpenId} />}
      {tab === "recurring" && <RecurringTab canManage={canManage} onOpenInvoice={setOpenId} />}
      {tab === "settings" && <InvoiceSettingsTab canManage={canManage} />}

      <InvoiceSheet
        invoiceId={openId}
        version={version}
        canManage={canManage}
        onClose={() => setOpenId(null)}
        onEdit={(i) => setEditor({ invoice: i })}
        onSend={setSending}
        onPayment={setPaying}
        onCredit={setCrediting}
        onChanged={() => reload()}
      />
      <InvoiceEditor
        open={!!editor}
        onOpenChange={(o) => !o && setEditor(null)}
        invoice={editor?.invoice ?? null}
        presetClientId={editor?.clientId}
        states={states}
        onSaved={(i, created) => {
          refresh(created ? "Draft saved. Check it, then send it (it gets its number then)." : "Draft saved");
          setOpenId(i.id);
        }}
      />
      <SendInvoiceDialog invoice={sending} onOpenChange={(o) => !o && setSending(null)} onDone={(_, msg, ok) => refresh(msg, ok ? "success" : "warning")} />
      <PaymentDialog invoice={paying} onOpenChange={(o) => !o && setPaying(null)} onDone={(_, msg) => refresh(msg)} />
      <CreditNoteDialog invoice={crediting} onOpenChange={(o) => !o && setCrediting(null)} onDone={(_, msg) => refresh(msg)} />
      <FromProposalDialog
        proposal={fromProposal}
        onOpenChange={(o) => !o && setFromProposal(null)}
        onDone={(i) => {
          refresh(`Draft made from the proposal: ${i.title ?? ""}`);
          setOpenId(i.id);
        }}
      />
    </>
  );
}
