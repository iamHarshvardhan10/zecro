import { createSlice, nanoid, type PayloadAction } from "@reduxjs/toolkit";

import { EXPENSES, INVOICES } from "@/data/mock/finance";
import type {
  Expense,
  ExpenseStatus,
  ID,
  Invoice,
  InvoiceStatus,
} from "@/types/dashboard";

export type FinanceState = {
  invoices: Invoice[];
  expenses: Expense[];
};

const initialState: FinanceState = {
  invoices: INVOICES,
  expenses: EXPENSES,
};

export type NewInvoiceInput = Pick<Invoice, "client" | "amount" | "dueDate">;

/** Next sequential invoice number, e.g. INV-2051. */
function nextInvoiceNumber(invoices: Invoice[]) {
  const highest = invoices.reduce((max, invoice) => {
    const n = Number(invoice.number.replace(/\D/g, ""));
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
  return `INV-${highest + 1}`;
}

const financeSlice = createSlice({
  name: "finance",
  initialState,
  reducers: {
    createInvoice(state, action: PayloadAction<NewInvoiceInput>) {
      state.invoices.unshift({
        ...action.payload,
        id: nanoid(),
        number: nextInvoiceNumber(state.invoices),
        issueDate: new Date().toISOString().slice(0, 10),
        status: "draft",
      });
    },
    setInvoiceStatus(state, action: PayloadAction<{ id: ID; status: InvoiceStatus }>) {
      const invoice = state.invoices.find((item) => item.id === action.payload.id);
      if (invoice) invoice.status = action.payload.status;
    },
    deleteInvoice(state, action: PayloadAction<ID>) {
      state.invoices = state.invoices.filter((invoice) => invoice.id !== action.payload);
    },
    setExpenseStatus(state, action: PayloadAction<{ id: ID; status: ExpenseStatus }>) {
      const expense = state.expenses.find((item) => item.id === action.payload.id);
      if (expense) expense.status = action.payload.status;
    },
  },
  selectors: {
    selectInvoices: (state) => state.invoices,
    selectExpenses: (state) => state.expenses,
  },
});

export const { createInvoice, setInvoiceStatus, deleteInvoice, setExpenseStatus } =
  financeSlice.actions;
export const { selectInvoices, selectExpenses } = financeSlice.selectors;
export default financeSlice;
