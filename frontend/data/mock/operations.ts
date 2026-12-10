import type {
  Activity,
  Employee,
  LeaveRequest,
  Notification,
  Product,
  ReportDefinition,
} from "@/types/dashboard";

export const PRODUCTS: Product[] = [
  { id: "pd1", sku: "HW-1001", name: "Barcode scanner", category: "Hardware", stock: 42, reorderLevel: 20, unitCost: 85, unitPrice: 149, supplier: "ScanTech", warehouse: "Berlin" },
  { id: "pd2", sku: "HW-1002", name: "Receipt printer", category: "Hardware", stock: 8, reorderLevel: 15, unitCost: 120, unitPrice: 219, supplier: "PrintCo", warehouse: "Berlin" },
  { id: "pd3", sku: "HW-1003", name: "POS tablet stand", category: "Hardware", stock: 64, reorderLevel: 25, unitCost: 32, unitPrice: 69, supplier: "MountIt", warehouse: "Austin" },
  { id: "pd4", sku: "SW-2001", name: "POS licence (annual)", category: "Software", stock: 500, reorderLevel: 100, unitCost: 40, unitPrice: 199, supplier: "Internal", warehouse: "Digital" },
  { id: "pd5", sku: "CN-3001", name: "Thermal paper rolls (50)", category: "Consumables", stock: 12, reorderLevel: 30, unitCost: 18, unitPrice: 39, supplier: "PaperPlus", warehouse: "Austin" },
  { id: "pd6", sku: "CN-3002", name: "Label stickers (1000)", category: "Consumables", stock: 0, reorderLevel: 20, unitCost: 9, unitPrice: 24, supplier: "PaperPlus", warehouse: "Berlin" },
  { id: "pd7", sku: "HW-1004", name: "Cash drawer", category: "Hardware", stock: 27, reorderLevel: 10, unitCost: 75, unitPrice: 139, supplier: "SafeBox", warehouse: "Austin" },
  { id: "pd8", sku: "HW-1005", name: "Card reader", category: "Hardware", stock: 18, reorderLevel: 20, unitCost: 45, unitPrice: 99, supplier: "PayDevices", warehouse: "Berlin" },
  { id: "pd9", sku: "SV-4001", name: "On-site installation", category: "Services", stock: 999, reorderLevel: 0, unitCost: 60, unitPrice: 180, supplier: "Internal", warehouse: "Digital" },
];

export const EMPLOYEES: Employee[] = [
  { id: "em1", name: "Olivia Brown", email: "olivia@zecro.io", department: "Sales", position: "Account Executive", status: "active", salary: 78000, joinedAt: "2023-02-01" },
  { id: "em2", name: "Mia Turner", email: "mia@zecro.io", department: "Delivery", position: "Project Lead", status: "active", salary: 92000, joinedAt: "2022-06-15" },
  { id: "em3", name: "Noah Wilson", email: "noah@zecro.io", department: "Finance", position: "Finance Manager", status: "remote", salary: 88000, joinedAt: "2022-09-01" },
  { id: "em4", name: "Ava Patel", email: "ava@zecro.io", department: "Design", position: "Product Designer", status: "on_leave", salary: 81000, joinedAt: "2024-01-10" },
  { id: "em5", name: "Ethan Hughes", email: "ethan@zecro.io", department: "Engineering", position: "Senior Engineer", status: "active", salary: 115000, joinedAt: "2023-05-22" },
  { id: "em6", name: "Liam Scott", email: "liam@zecro.io", department: "Engineering", position: "Frontend Engineer", status: "remote", salary: 96000, joinedAt: "2024-08-05" },
  { id: "em7", name: "Isla Green", email: "isla@zecro.io", department: "Support", position: "Customer Success", status: "active", salary: 61000, joinedAt: "2025-03-03" },
  { id: "em8", name: "Jacob King", email: "jacob@zecro.io", department: "Sales", position: "SDR", status: "offboarding", salary: 54000, joinedAt: "2025-01-20" },
];

export const LEAVE_REQUESTS: LeaveRequest[] = [
  { id: "lv1", employee: "Ava Patel", type: "parental", from: "2026-11-15", to: "2027-01-15", days: 44, status: "approved" },
  { id: "lv2", employee: "Ethan Hughes", type: "vacation", from: "2026-12-22", to: "2026-12-31", days: 6, status: "pending" },
  { id: "lv3", employee: "Isla Green", type: "sick", from: "2026-11-27", to: "2026-11-28", days: 2, status: "pending" },
  { id: "lv4", employee: "Liam Scott", type: "personal", from: "2026-12-08", to: "2026-12-08", days: 1, status: "pending" },
  { id: "lv5", employee: "Olivia Brown", type: "vacation", from: "2026-10-12", to: "2026-10-16", days: 5, status: "approved" },
];

export const RECENT_ACTIVITY: Activity[] = [
  { id: "a1", actor: "Olivia Brown", action: "won deal", target: "Data dashboard · Spectrum", time: "12m ago" },
  { id: "a2", actor: "Noah Wilson", action: "approved expense", target: "AWS hosting", time: "48m ago" },
  { id: "a3", actor: "Mia Turner", action: "moved task to Review", target: "Payroll export", time: "2h ago" },
  { id: "a4", actor: "Acme Studio", action: "paid invoice", target: "INV-2041", time: "3h ago" },
  { id: "a5", actor: "Ethan Hughes", action: "submitted expense", target: "MacBook Pro", time: "Yesterday" },
  { id: "a6", actor: "Ava Wright", action: "viewed proposal", target: "Mobile app MVP", time: "Yesterday" },
];

export const NOTIFICATIONS: Notification[] = [
  { id: "n1", title: "Invoice overdue", description: "INV-2043 for NextWave is 13 days overdue.", time: "5m ago", read: false },
  { id: "n2", title: "Low stock", description: "Label stickers (1000) are out of stock.", time: "1h ago", read: false },
  { id: "n3", title: "Leave request", description: "Isla Green requested 2 days of sick leave.", time: "2h ago", read: false },
  { id: "n4", title: "Proposal viewed", description: "Pulse Health opened “Mobile app MVP”.", time: "Yesterday", read: true },
];

export const REPORTS: ReportDefinition[] = [
  { id: "r1", name: "Accounts receivable", description: "All invoices with status and due dates.", category: "Finance", dataset: "invoices" },
  { id: "r2", name: "Expense ledger", description: "Every submitted expense with approval status.", category: "Finance", dataset: "expenses" },
  { id: "r3", name: "Client book", description: "Clients, owners and lifetime value.", category: "Sales", dataset: "clients" },
  { id: "r4", name: "Headcount & payroll", description: "Employees by department and salary.", category: "People", dataset: "employees" },
  { id: "r5", name: "Stock valuation", description: "Inventory levels with cost and retail value.", category: "Operations", dataset: "products" },
];
