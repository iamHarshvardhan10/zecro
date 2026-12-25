import type { PageSettings } from "./documents";

export type Ref = { id: string; name: string };
export type InvoiceStatus = "draft" | "sent" | "partially_paid" | "paid" | "cancelled";
export type PaymentMode = "upi" | "bank_transfer" | "cheque" | "cash" | "card" | "other";
export type InvoiceFrequency = "monthly" | "quarterly" | "half_yearly" | "yearly";

export type InvoiceItem = {
  description: string;
  details?: string | null;
  hsn?: string | null;
  quantity: number;
  unit?: string | null;
  rate: number;
  discountPct: number;
  gstRate: number;
};

export type InvoiceSummary = {
  id: string;
  number: string | null;
  title: string | null;
  status: InvoiceStatus;
  overdue: boolean;
  daysOverdue: number;
  client: Ref | null;
  issueDate: string;
  dueDate: string;
  total: number;
  paid: number;
  credited: number;
  balance: number;
  sentAt: string | null;
  viewedAt: string | null;
  reminderCount: number;
  recurring: { id: string; title: string } | null;
  billingEmails: string[];
  updatedAt: string;
};

export type PricedLine = InvoiceItem & { base: number; discount: number; taxable: number; cgst: number; sgst: number; igst: number; total: number };

export type InvoiceDetail = InvoiceSummary & {
  placeOfSupply: string;
  intra: boolean;
  items: InvoiceItem[];
  lines: PricedLine[];
  subtotal: number;
  discountTotal: number;
  taxableTotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  taxSummary: { hsn: string | null; rate: number; taxable: number; cgst: number; sgst: number; igst: number }[];
  amountPaid: number;
  tdsTotal: number;
  notes: string | null;
  terms: string | null;
  seller: { name: string; gstin: string | null; state: string | null };
  buyer: { name: string; legalName: string; gstin: string | null; state: string | null; address: string; email: string | null; contactName: string | null };
  project: Ref | null;
  proposal: { id: string; number: string } | null;
  link: string;
  createdBy: Ref | null;
  createdAt: string;
  cancelledAt: string | null;
  payments: { id: string; date: string; amount: number; tds: number; mode: PaymentMode; reference: string | null; note: string | null; recordedBy: Ref | null }[];
  creditNotes: { id: string; number: string; date: string; reason: string; total: number; createdBy: Ref | null }[];
};

export type InvoiceList = {
  invoices: InvoiceSummary[];
  stats: { outstanding: number; overdue: number; overdueCount: number; invoicedThisFy: number; receivedThisMonth: number; drafts: number };
};

export type InvoiceInput = Partial<{
  clientId: string;
  projectId: string | null;
  proposalId: string | null;
  title: string | null;
  issueDate: string;
  dueDate: string;
  placeOfSupply: string;
  items: InvoiceItem[];
  notes: string | null;
  terms: string | null;
}>;

export type InvoiceSettings = {
  legalName: string | null;
  gstin: string | null;
  pan: string | null;
  state: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  bankName: string | null;
  accountName: string | null;
  accountNumber: string | null;
  ifsc: string | null;
  branch: string | null;
  upiId: string | null;
  prefix: string;
  nextNumber: number;
  cnPrefix: string;
  cnNextNumber: number;
  /** The financial year the two next numbers belong to, e.g. "2026-27". */
  financialYear: string;
  dueDays: number;
  terms: string | null;
  notes: string | null;
  templateId: string | null;
  emailMessage: string | null;
  remindersOn: boolean;
  reminderDays: number[];
  organization: { name: string; address: string | null; phone: string | null };
  ready: boolean;
};

export type Ageing = { current: number; d30: number; d60: number; d90: number; d90plus: number };

export type ClientBilling = {
  client: Ref;
  emails: string[];
  invoiced: number;
  received: number;
  outstanding: number;
  overdue: number;
  openInvoices: number;
  ageing: Ageing;
};

export type Statement = {
  client: { id: string; name: string; legalName: string | null; gstin: string | null; emails: string[] };
  from: string;
  to: string;
  opening: number;
  closing: number;
  rows: { date: string; kind: "invoice" | "payment" | "tds" | "credit_note"; ref: string; detail: string; debit: number; credit: number; balance: number; invoiceId: string }[];
  openInvoices: { id: string; number: string; issueDate: string; dueDate: string; total: number; balance: number; overdue: boolean }[];
  ageing: Ageing;
};

export type Recurring = {
  id: string;
  title: string;
  client: Ref | null;
  project: Ref | null;
  items: InvoiceItem[];
  frequency: InvoiceFrequency;
  nextDate: string;
  endDate: string | null;
  dueDays: number;
  autoSend: boolean;
  active: boolean;
  notes: string | null;
  lastRunAt: string | null;
  invoiceCount: number;
  amount: number;
};

export type RecurringInput = Partial<{
  clientId: string;
  projectId: string | null;
  title: string;
  items: InvoiceItem[];
  frequency: InvoiceFrequency;
  nextDate: string;
  endDate: string | null;
  dueDays: number;
  autoSend: boolean;
  active: boolean;
  notes: string | null;
}>;

export type BulkResult = { sent: number; failed: number; results: { id: string; number?: string | null; client?: string; ok: boolean; message: string }[] };

export type PublicInvoice = {
  number: string;
  title: string | null;
  status: InvoiceStatus;
  overdue: boolean;
  seller: { name: string; bank: { bankName: string | null; accountName: string | null; accountNumber: string | null; ifsc: string | null; branch: string | null; upiId: string | null } | null };
  client: string;
  issueDate: string;
  dueDate: string;
  total: number;
  balance: number;
  document: { header: string; content: string; footer: string; page: PageSettings };
};

export type InvoiceOptions = {
  clients: { id: string; name: string; state: string | null; gstin: string | null; hasEmail: boolean }[];
  projects: { id: string; name: string; clientId: string }[];
  proposals: { id: string; number: string; title: string; clientId: string | null; value: number; invoiced: number }[];
  seller: { state: string | null; dueDays: number; notes: string | null; terms: string | null };
};
