/** Finance. Mirrors backend/src/services/finance.service.js and financeReports.service.js. */

type Ref = { id: string; name: string };
export type PaymentMode = "upi" | "bank_transfer" | "cheque" | "cash" | "card" | "other";
export type ExpenseStatus = "pending" | "approved" | "rejected" | "reimbursed";
export type BillStatus = "open" | "partially_paid" | "paid" | "cancelled";
export type FileRef = { id: string; name: string; contentType: string; size: number };

/** Money in, costs and profit for a client, project or the company. */
export type Totals = {
  invoiced: number;
  revenue: number;
  received: number;
  outstanding: number;
  expenses: number;
  bills: number;
  salaries: number;
  costs: number;
  profit: number;
  margin: number | null;
};

export type ProjectBudget = { amount: number; spent: number; used: number | null; left?: number };

export type LedgerProject = {
  project: { id: string; name: string; status: string; dueDate: string | null };
  totals: Totals;
  budget: ProjectBudget;
};

export type Ledger = {
  period: { from: string; to: string };
  totals: Totals;
  clients: { client: Ref; totals: Totals; projects: LedgerProject[]; other: Totals }[];
  internalProjects: LedgerProject[];
  overhead: Totals;
};

export type MonthRow = {
  month: string;
  revenue: number;
  expenses: number;
  bills: number;
  salaries: number;
  costs: number;
  profit: number;
  cashIn: number;
  cashOut: number;
  netCash: number;
  gstOut: number;
  gstIn: number;
  gstNet: number;
};

export type FinanceOverview = {
  period: { from: string; to: string };
  totals: Totals;
  netCash: number;
  receivables: { total: number; overdue: number };
  payables: { total: number; overdue: number; open: number };
  claims: { pending: { count: number; amount: number }; toReimburse: { count: number; amount: number } };
  unbilled: { count: number; amount: number };
  months: MonthRow[];
  categoriesThisMonth: { category: string; spent: number; limit: number | null; used: number | null }[];
  topClients: { client: Ref; totals: Totals }[];
  overBudget: (LedgerProject & { client: Ref | null })[];
  overhead: Totals;
};

export type Expense = {
  id: string;
  kind: "company" | "claim";
  date: string;
  description: string;
  vendor: string | null;
  category: string;
  amount: number;
  gstAmount: number;
  total: number;
  paymentMode: PaymentMode | null;
  reference: string | null;
  client: Ref | null;
  project: Ref | null;
  billable: boolean;
  invoice: { id: string; number: string | null; status: string } | null;
  status: ExpenseStatus;
  submittedBy: Ref | null;
  reviewedBy: Ref | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  reimbursedAt: string | null;
  notes: string | null;
  receipts: FileRef[];
  createdAt: string;
  canEdit: boolean;
};

export type ExpenseInput = {
  kind?: "company" | "claim";
  date: string;
  description: string;
  vendor?: string | null;
  category: string;
  amount: number;
  gstAmount?: number;
  paymentMode?: PaymentMode | null;
  reference?: string | null;
  clientId?: string | null;
  projectId?: string | null;
  billable?: boolean;
  notes?: string | null;
};

export type VendorBill = {
  id: string;
  supplier: Ref | null;
  vendorName: string;
  billNumber: string | null;
  billDate: string;
  dueDate: string | null;
  description: string;
  category: string;
  subtotal: number;
  gstAmount: number;
  total: number;
  amountPaid: number;
  tdsAmount: number;
  balance: number;
  status: BillStatus;
  overdue: boolean;
  client: Ref | null;
  project: Ref | null;
  billable: boolean;
  invoice: { id: string; number: string | null; status: string } | null;
  purchaseOrder: { id: string; number: string } | null;
  notes: string | null;
  createdBy: Ref | null;
  createdAt: string;
  payments: { id: string; date: string; amount: number; tds: number; mode: PaymentMode; reference: string | null; note: string | null; recordedBy: Ref | null }[];
  files: FileRef[];
};

export type BillInput = {
  supplierId?: string | null;
  vendorName?: string | null;
  saveSupplier?: boolean;
  billNumber?: string | null;
  billDate: string;
  dueDate?: string | null;
  description: string;
  category: string;
  subtotal: number;
  gstAmount?: number;
  clientId?: string | null;
  projectId?: string | null;
  billable?: boolean;
  purchaseOrderId?: string | null;
  notes?: string | null;
};

export type FinanceOptions = {
  categories: { key: string; label: string }[];
  clients: Ref[];
  projects: { id: string; name: string; clientId: string | null; clientName: string | null }[];
  suppliers: { id: string; name: string; gstin: string | null; paymentTerms: string | null }[];
  purchaseOrders: { id: string; number: string; supplierId: string; total: number; subtotal: number; taxTotal: number; orderDate: string }[];
  members: Ref[];
  canView: boolean;
  canManage: boolean;
};

type ListInvoice = {
  id: string;
  number: string | null;
  title: string | null;
  status: string;
  issueDate: string;
  dueDate: string;
  project: Ref | null;
  invoiced: number;
  revenue: number;
  gst: number;
  balance: number;
  received: number;
  overdue: boolean;
};
type ListExpense = Pick<Expense, "id" | "date" | "description" | "vendor" | "category" | "amount" | "gstAmount" | "total" | "status" | "kind" | "billable" | "project" | "submittedBy"> & { invoiceId: string | null };
type ListBill = Pick<VendorBill, "id" | "billDate" | "dueDate" | "vendorName" | "billNumber" | "description" | "category" | "subtotal" | "gstAmount" | "total" | "amountPaid" | "tdsAmount" | "balance" | "status" | "billable" | "project"> & { invoiceId: string | null };

export type FinanceDetail = {
  totals: Totals;
  invoices: ListInvoice[];
  expenses: ListExpense[];
  bills: ListBill[];
  salaries: { userId: string; name: string; amount: number; tasks: number; months: number }[];
  unbilled: { kind: "expense" | "bill"; id: string; date: string; description: string; amount: number }[];
  trend: { month: string; revenue: number; costs: number; received: number }[];
};

export type ProjectFinance = FinanceDetail & {
  project: { id: string; name: string; status: string; budget: number; startDate: string | null; dueDate: string | null; progress: number; client: Ref | null; lead: Ref | null };
  budget: ProjectBudget;
};

export type ClientFinance = FinanceDetail & { client: Ref; projects: LedgerProject[] };
