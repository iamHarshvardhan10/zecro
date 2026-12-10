"use client";

import { AlertTriangle, CheckCircle2, Download, FileClock, Send, Trash2, Wallet } from "lucide-react";
import { useState } from "react";

import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { RowActions } from "@/components/dashboard/common/RowActions";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { INVOICE_STATUS } from "@/constants/dashboard/status";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatDate } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { deleteInvoice, selectInvoices, setInvoiceStatus } from "@/redux/slices/financeSlice";
import type { Invoice, InvoiceStatus } from "@/types/dashboard";

import { CreateInvoiceDialog } from "./CreateInvoiceDialog";

type Filter = "all" | InvoiceStatus;

const sumBy = (invoices: Invoice[], status: InvoiceStatus) =>
  invoices.filter((i) => i.status === status).reduce((sum, i) => sum + i.amount, 0);

export function InvoicesView() {
  const dispatch = useAppDispatch();
  const invoices = useAppSelector(selectInvoices);
  const [filter, setFilter] = useState<Filter>("all");

  const filtered = filter === "all" ? invoices : invoices.filter((i) => i.status === filter);
  const count = (status: InvoiceStatus) => invoices.filter((i) => i.status === status).length;

  const columns: Column<Invoice>[] = [
    { id: "number", header: "Invoice", sortKey: "number", cell: (i) => <span className="font-medium">{i.number}</span> },
    { id: "client", header: "Client", sortKey: "client", cell: (i) => i.client },
    { id: "issued", header: "Issued", sortKey: "issueDate", cell: (i) => formatDate(i.issueDate), className: "hidden md:table-cell" },
    { id: "due", header: "Due", sortKey: "dueDate", cell: (i) => formatDate(i.dueDate), className: "hidden sm:table-cell" },
    { id: "status", header: "Status", sortKey: "status", cell: (i) => <StatusPill {...INVOICE_STATUS[i.status]} /> },
    { id: "amount", header: "Amount", sortKey: "amount", align: "right", cell: (i) => formatCurrency(i.amount) },
    {
      id: "actions",
      header: "",
      align: "right",
      className: "w-12",
      cell: (i) => (
        <RowActions
          label={`Actions for ${i.number}`}
          actions={[
            { label: "Mark as sent", icon: Send, disabled: i.status !== "draft", onSelect: () => dispatch(setInvoiceStatus({ id: i.id, status: "sent" })) },
            { label: "Mark as paid", icon: CheckCircle2, disabled: i.status === "paid", onSelect: () => dispatch(setInvoiceStatus({ id: i.id, status: "paid" })) },
            { label: "Delete", icon: Trash2, destructive: true, onSelect: () => dispatch(deleteInvoice(i.id)) },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Invoices"
        description="Bill clients, track payments and chase overdue invoices."
        actions={
          <>
            <Button variant="outline" className="rounded-full" onClick={() => downloadCsv("invoices", filtered)}>
              <Download /> Export
            </Button>
            <CreateInvoiceDialog />
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Paid" value={formatCurrency(sumBy(invoices, "paid"))} icon={CheckCircle2} accent="lime" hint={`${count("paid")} invoices`} />
        <StatCard label="Awaiting payment" value={formatCurrency(sumBy(invoices, "sent"))} icon={Wallet} accent="blue" hint={`${count("sent")} invoices`} />
        <StatCard label="Overdue" value={formatCurrency(sumBy(invoices, "overdue"))} icon={AlertTriangle} accent="purple" hint={`${count("overdue")} invoices`} />
        <StatCard label="Drafts" value={formatCurrency(sumBy(invoices, "draft"))} icon={FileClock} accent="lime" hint={`${count("draft")} invoices`} />
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        getRowId={(i) => i.id}
        searchKeys={["number", "client"]}
        searchPlaceholder="Search invoices…"
        initialSort={{ key: "issueDate", direction: "desc" }}
        toolbar={
          <FilterTabs<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All", count: invoices.length },
              ...(Object.keys(INVOICE_STATUS) as InvoiceStatus[]).map((status) => ({
                value: status,
                label: INVOICE_STATUS[status].label,
                count: count(status),
              })),
            ]}
          />
        }
      />
    </>
  );
}
