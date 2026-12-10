import type { CalendarEvent, Project, Task } from "@/types/dashboard";

export const PROJECTS: Project[] = [
  { id: "p1", name: "BuildFlow Portal", client: "BuildFlow", status: "active", progress: 68, budget: 42000, spent: 27100, startDate: "2026-08-01", dueDate: "2026-12-20", team: ["Olivia Brown", "Noah Wilson", "Mia Turner"], accent: "purple" },
  { id: "p2", name: "CloudBridge Migration", client: "CloudBridge", status: "active", progress: 42, budget: 65000, spent: 30500, startDate: "2026-09-15", dueDate: "2027-02-28", team: ["Mia Turner", "Ethan Hughes"], accent: "blue" },
  { id: "p3", name: "GreenLeaf Storefront", client: "GreenLeaf", status: "completed", progress: 100, budget: 24000, spent: 22800, startDate: "2026-04-10", dueDate: "2026-09-30", team: ["Noah Wilson", "Ava Patel"], accent: "lime" },
  { id: "p4", name: "PrintPilot Rebrand", client: "PrintPilot", status: "on_hold", progress: 25, budget: 18000, spent: 6100, startDate: "2026-10-01", dueDate: "2027-01-31", team: ["Olivia Brown"], accent: "purple" },
  { id: "p5", name: "Vertex ERP Rollout", client: "Vertex Systems", status: "active", progress: 81, budget: 120000, spent: 101500, startDate: "2026-03-01", dueDate: "2026-12-15", team: ["Mia Turner", "Ethan Hughes", "Ava Patel", "Noah Wilson"], accent: "blue" },
  { id: "p6", name: "Horizon Campaign", client: "Horizon", status: "planning", progress: 8, budget: 30000, spent: 1200, startDate: "2026-12-01", dueDate: "2027-03-15", team: ["Ava Patel", "Olivia Brown"], accent: "lime" },
];

export const TASKS: Task[] = [
  { id: "t1", title: "Improve lead tracking with automated follow-ups", project: "BuildFlow Portal", assignee: "Olivia Brown", status: "backlog", priority: "medium", dueDate: "2026-12-12", tags: ["CRM"] },
  { id: "t2", title: "Create proposal templates", project: "Horizon Campaign", assignee: "Ava Patel", status: "backlog", priority: "low", dueDate: "2026-12-18", tags: ["Design"] },
  { id: "t3", title: "Add invoice reminders to finance flow", project: "Vertex ERP Rollout", assignee: "Mia Turner", status: "todo", priority: "high", dueDate: "2026-12-02", tags: ["Finance"] },
  { id: "t4", title: "Consolidate customer messages in one inbox", project: "CloudBridge Migration", assignee: "Ethan Hughes", status: "todo", priority: "medium", dueDate: "2026-12-05", tags: ["CRM"] },
  { id: "t5", title: "Migrate user accounts to new database", project: "CloudBridge Migration", assignee: "Mia Turner", status: "in_progress", priority: "urgent", dueDate: "2026-11-29", tags: ["Backend"] },
  { id: "t6", title: "Design onboarding screens", project: "BuildFlow Portal", assignee: "Ava Patel", status: "in_progress", priority: "high", dueDate: "2026-12-01", tags: ["Design"] },
  { id: "t7", title: "Payroll export for accounting", project: "Vertex ERP Rollout", assignee: "Noah Wilson", status: "review", priority: "high", dueDate: "2026-11-30", tags: ["Finance"] },
  { id: "t8", title: "QA checklist for release 2.1", project: "BuildFlow Portal", assignee: "Ethan Hughes", status: "review", priority: "medium", dueDate: "2026-12-03", tags: ["QA"] },
  { id: "t9", title: "Set up warehouse barcode scanning", project: "Vertex ERP Rollout", assignee: "Noah Wilson", status: "done", priority: "medium", dueDate: "2026-11-20", tags: ["Inventory"] },
  { id: "t10", title: "Client kickoff deck", project: "Horizon Campaign", assignee: "Olivia Brown", status: "done", priority: "low", dueDate: "2026-11-18", tags: ["Sales"] },
];

export const CALENDAR_EVENTS: CalendarEvent[] = [
  { id: "e1", title: "Team stand-up", type: "meeting", day: 0, start: 9, duration: 0.5, attendees: ["Team"] },
  { id: "e2", title: "Acme Studio review", type: "call", day: 0, start: 11, duration: 1, attendees: ["Ethan Parker", "Olivia Brown"] },
  { id: "e3", title: "Site visit – Vertex", type: "site_visit", day: 1, start: 10, duration: 3, attendees: ["Mia Turner", "Noah Wilson"], location: "Vertex HQ" },
  { id: "e4", title: "Team stand-up", type: "meeting", day: 1, start: 9, duration: 0.5, attendees: ["Team"] },
  { id: "e5", title: "Proposal call – Pulse Health", type: "call", day: 2, start: 14, duration: 1, attendees: ["Ava Wright", "Mia Turner"] },
  { id: "e6", title: "Sprint planning", type: "meeting", day: 2, start: 10, duration: 1.5, attendees: ["Team"] },
  { id: "e7", title: "Invoice batch due", type: "deadline", day: 3, start: 17, duration: 1, attendees: ["Finance"] },
  { id: "e8", title: "Design critique", type: "meeting", day: 3, start: 13, duration: 1, attendees: ["Ava Patel", "Olivia Brown"] },
  { id: "e9", title: "Petal Market negotiation", type: "call", day: 4, start: 11.5, duration: 1, attendees: ["Chloe Evans", "Olivia Brown"] },
  { id: "e10", title: "Vertex go-live", type: "deadline", day: 4, start: 15, duration: 1, attendees: ["Vertex team"] },
];
