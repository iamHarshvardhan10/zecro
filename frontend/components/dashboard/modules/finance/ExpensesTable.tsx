"use client";

import { Check, X } from "lucide-react";

import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { EXPENSE_CATEGORY_LABEL, EXPENSE_STATUS } from "@/constants/dashboard/status";
import { formatCurrency, formatDate } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { selectExpenses, setExpenseStatus } from "@/redux/slices/financeSlice";
import type { Expense } from "@/types/dashboard";

export function ExpensesTable() {
  const dispatch = useAppDispatch();
  const expenses = useAppSelector(selectExpenses);

  const columns: Column<Expense>[] = [
    { id: "description", header: "Expense", sortKey: "description", cell: (e) => <span className="font-medium">{e.description}</span> },
    { id: "category", header: "Category", sortKey: "category", cell: (e) => EXPENSE_CATEGORY_LABEL[e.category], className: "hidden md:table-cell" },
    { id: "by", header: "Submitted by", sortKey: "submittedBy", cell: (e) => e.submittedBy, className: "hidden lg:table-cell" },
    { id: "date", header: "Date", sortKey: "date", cell: (e) => formatDate(e.date), className: "hidden sm:table-cell" },
    { id: "status", header: "Status", sortKey: "status", cell: (e) => <StatusPill {...EXPENSE_STATUS[e.status]} /> },
    { id: "amount", header: "Amount", sortKey: "amount", align: "right", cell: (e) => formatCurrency(e.amount) },
    {
      id: "review",
      header: "",
      align: "right",
      className: "w-20",
      cell: (e) =>
        e.status === "pending" ? (
          <div className="flex justify-end gap-1">
            <Button size="icon-sm" variant="outline" aria-label={`Approve ${e.description}`} onClick={() => dispatch(setExpenseStatus({ id: e.id, status: "approved" }))}>
              <Check />
            </Button>
            <Button size="icon-sm" variant="outline" aria-label={`Reject ${e.description}`} onClick={() => dispatch(setExpenseStatus({ id: e.id, status: "rejected" }))}>
              <X />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <DataTable
      data={expenses}
      columns={columns}
      getRowId={(e) => e.id}
      searchKeys={["description", "submittedBy", "category"]}
      searchPlaceholder="Search expenses…"
      initialSort={{ key: "date", direction: "desc" }}
    />
  );
}
