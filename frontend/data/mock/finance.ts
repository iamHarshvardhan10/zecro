import type { Budget, Expense, Invoice, Proposal } from "@/types/dashboard";

export const INVOICES: Invoice[] = [
  { id: "i1", number: "INV-2041", client: "Acme Studio", amount: 8100, issueDate: "2026-10-28", dueDate: "2026-11-27", status: "paid" },
  { id: "i2", number: "INV-2042", client: "Spectrum", amount: 12400, issueDate: "2026-11-01", dueDate: "2026-12-01", status: "sent" },
  { id: "i3", number: "INV-2043", client: "NextWave", amount: 22750, issueDate: "2026-10-15", dueDate: "2026-11-14", status: "overdue" },
  { id: "i4", number: "INV-2044", client: "Vertex Systems", amount: 41000, issueDate: "2026-11-05", dueDate: "2026-12-05", status: "sent" },
  { id: "i5", number: "INV-2045", client: "GreenLeaf", amount: 3600, issueDate: "2026-11-08", dueDate: "2026-12-08", status: "paid" },
  { id: "i6", number: "INV-2046", client: "Horizon", amount: 9800, issueDate: "2026-11-12", dueDate: "2026-12-12", status: "draft" },
  { id: "i7", number: "INV-2047", client: "CloudBridge", amount: 15300, issueDate: "2026-10-20", dueDate: "2026-11-19", status: "overdue" },
  { id: "i8", number: "INV-2048", client: "Laura", amount: 4200, issueDate: "2026-11-18", dueDate: "2026-12-18", status: "sent" },
  { id: "i9", number: "INV-2049", client: "PrintPilot", amount: 6700, issueDate: "2026-11-20", dueDate: "2026-12-20", status: "paid" },
  { id: "i10", number: "INV-2050", client: "BuildFlow", amount: 11250, issueDate: "2026-11-24", dueDate: "2026-12-24", status: "draft" },
];

export const PROPOSALS: Proposal[] = [
  { id: "pr1", title: "Mobile app MVP", client: "Pulse Health", value: 85000, status: "viewed", sentAt: "2026-11-18", validUntil: "2026-12-18", owner: "Mia Turner" },
  { id: "pr2", title: "Ops automation", client: "Harbor Freight Co", value: 36000, status: "sent", sentAt: "2026-11-22", validUntil: "2026-12-22", owner: "Noah Wilson" },
  { id: "pr3", title: "E-commerce migration", client: "Petal Market", value: 52000, status: "accepted", sentAt: "2026-11-02", validUntil: "2026-12-02", owner: "Olivia Brown" },
  { id: "pr4", title: "Data dashboard", client: "Spectrum", value: 28000, status: "accepted", sentAt: "2026-10-25", validUntil: "2026-11-25", owner: "Olivia Brown" },
  { id: "pr5", title: "SEO package", client: "Nimbus", value: 9000, status: "declined", sentAt: "2026-10-30", validUntil: "2026-11-30", owner: "Noah Wilson" },
  { id: "pr6", title: "Brand refresh", client: "Kite & Co", value: 24000, status: "draft", sentAt: null, validUntil: "2027-01-10", owner: "Olivia Brown" },
  { id: "pr7", title: "Support contract", client: "Atlas Legal", value: 15000, status: "viewed", sentAt: "2026-11-20", validUntil: "2026-12-20", owner: "Mia Turner" },
];

export const EXPENSES: Expense[] = [
  { id: "x1", description: "November payroll", category: "payroll", amount: 68400, date: "2026-11-25", submittedBy: "Noah Wilson", status: "approved" },
  { id: "x2", description: "Figma & Notion seats", category: "software", amount: 1240, date: "2026-11-03", submittedBy: "Ava Patel", status: "approved" },
  { id: "x3", description: "LinkedIn ads – Q4", category: "marketing", amount: 4800, date: "2026-11-10", submittedBy: "Olivia Brown", status: "approved" },
  { id: "x4", description: "Office rent", category: "office", amount: 7200, date: "2026-11-01", submittedBy: "Noah Wilson", status: "approved" },
  { id: "x5", description: "Flights to Vertex HQ", category: "travel", amount: 1860, date: "2026-11-14", submittedBy: "Mia Turner", status: "pending" },
  { id: "x6", description: "MacBook Pro for new hire", category: "equipment", amount: 2899, date: "2026-11-19", submittedBy: "Ethan Hughes", status: "pending" },
  { id: "x7", description: "Conference booth", category: "marketing", amount: 3500, date: "2026-11-21", submittedBy: "Olivia Brown", status: "rejected" },
  { id: "x8", description: "AWS hosting", category: "software", amount: 2310, date: "2026-11-24", submittedBy: "Ethan Hughes", status: "approved" },
];

export const BUDGETS: Budget[] = [
  { category: "payroll", limit: 72000, spent: 68400 },
  { category: "software", limit: 5000, spent: 3550 },
  { category: "marketing", limit: 10000, spent: 4800 },
  { category: "office", limit: 8000, spent: 7200 },
  { category: "travel", limit: 3000, spent: 1860 },
  { category: "equipment", limit: 4000, spent: 2899 },
];

/** Monthly revenue vs expenses for the last 12 months (in USD). */
export const CASH_FLOW = [
  { month: "Dec", revenue: 82000, expenses: 61000 },
  { month: "Jan", revenue: 76000, expenses: 64000 },
  { month: "Feb", revenue: 88000, expenses: 66000 },
  { month: "Mar", revenue: 94000, expenses: 70000 },
  { month: "Apr", revenue: 91000, expenses: 69000 },
  { month: "May", revenue: 102000, expenses: 72000 },
  { month: "Jun", revenue: 110000, expenses: 74000 },
  { month: "Jul", revenue: 106000, expenses: 78000 },
  { month: "Aug", revenue: 118000, expenses: 80000 },
  { month: "Sep", revenue: 124000, expenses: 82000 },
  { month: "Oct", revenue: 131000, expenses: 85000 },
  { month: "Nov", revenue: 139000, expenses: 88000 },
];
