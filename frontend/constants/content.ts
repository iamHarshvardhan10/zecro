import {
  AudioWaveform,
  CalendarDays,
  Circle,
  Contact,
  FileText,
  Hash,
  Hexagon,
  Leaf,
  ListChecks,
  Mail,
  MessageSquare,
  Orbit,
  Receipt,
  Sparkles,
  Square,
  Triangle,
  Video,
  Zap,
} from "lucide-react";

import type {
  Benefit,
  CaseStudy,
  Company,
  Feature,
  Integration,
  ProductTab,
  ProductTabId,
  Testimonial,
} from "@/types";

export const PRODUCT_TABS: ProductTab[] = [
  { id: "crm", label: "CRM", icon: Contact },
  { id: "invoicing", label: "Invoicing", icon: Receipt },
  { id: "scheduling", label: "Scheduling", icon: CalendarDays },
  { id: "proposals", label: "Proposals", icon: FileText },
  { id: "tasks", label: "Tasks", icon: ListChecks },
];

export const PRODUCT_TAB_MAP = Object.fromEntries(
  PRODUCT_TABS.map((tab) => [tab.id, tab]),
) as Record<ProductTabId, ProductTab>;

export const BENEFITS: Benefit[] = [
  {
    title: "Save Time",
    description:
      "Automate routine tasks and simplify daily operations so you can focus on growing your business.",
    accent: "blue",
  },
  {
    title: "Win More Clients",
    description:
      "Create fast, professional estimates and deliver a smooth experience that helps you close more deals.",
    accent: "purple",
  },
  {
    title: "Stay in Control",
    description:
      "Manage projects, clients, and finances in one place with clear insights for smarter decisions.",
    accent: "lime",
  },
];

export const COMPANIES: Company[] = [
  { name: "Spectrum", icon: AudioWaveform },
  { name: "NovaBrand", icon: Sparkles },
  { name: "NextWave", icon: Orbit },
  { name: "Vertex Systems", icon: Triangle },
  { name: "GreenLeaf", icon: Leaf },
  { name: "Laura", icon: Circle },
  { name: "Momentum", icon: Square },
  { name: "Horizon", icon: Hexagon },
];

export const FEATURES: Feature[] = [
  {
    id: "clients",
    title: "Client Management",
    description:
      "Build stronger relationships and manage every client interaction in one place. Track leads with CRM, create professional proposals, and keep your sales pipeline organized from first contact to signed deal.",
    modules: ["crm", "invoicing", "proposals", "scheduling"],
    accent: "purple",
    mockup: "taskBoard",
  },
  {
    id: "projects",
    title: "Project Management",
    description:
      "Plan, schedule, and deliver projects without the chaos. Organize tasks, manage timelines, and keep your team aligned with simple scheduling and clear project visibility.",
    modules: ["crm", "proposals", "scheduling"],
    accent: "blue",
    mockup: "projects",
  },
  {
    id: "finance",
    title: "Finance Management",
    description:
      "Stay on top of your business finances with minimal effort. Send invoices, track payments, and monitor revenue so you always know where your business stands.",
    modules: ["crm", "invoicing"],
    accent: "lime",
    mockup: "dashboard",
  },
];

export const TESTIMONIALS: Testimonial[] = [
  {
    id: "t1",
    quote:
      "A simple platform that quickly connected our shop with thousands of new customers.",
    name: "Linda Smith",
    role: "Small business owner",
  },
  {
    id: "t2",
    quote:
      "Great tool for scaling online flower sales without complex integrations.",
    name: "Daniel Carter",
    role: "Founder",
  },
  {
    id: "t3",
    quote:
      "After joining, our online revenue grew noticeably within months.",
    name: "Michael Turner",
    role: "Store manager",
  },
  {
    id: "t4",
    quote: "Reliable marketplace that brings consistent daily orders.",
    name: "David Harper",
    role: "Business owner",
  },
  {
    id: "t5",
    quote: "Easy onboarding and immediate results for our business.",
    name: "Natalie Collins",
    role: "CEO",
  },
  {
    id: "t6",
    quote:
      "It made delivery management and order flow much easier for our team.",
    name: "Alexander Reed",
    role: "Founder",
  },
  {
    id: "t7",
    quote:
      "Invoices go out the same day now. Our cash flow has never looked better.",
    name: "Priya Nair",
    role: "Operations lead",
  },
  {
    id: "t8",
    quote:
      "The scheduling module alone saves my team a few hours every single week.",
    name: "Tom Becker",
    role: "Studio owner",
  },
  {
    id: "t9",
    quote:
      "Clients love the proposals. They look polished and get signed faster.",
    name: "Sofia Alvarez",
    role: "Agency director",
  },
];

/** Number of testimonials visible before "See customer stories" is clicked. */
export const TESTIMONIALS_INITIAL_COUNT = 6;

export const INTEGRATIONS: Integration[] = [
  { name: "Notion", icon: FileText, angle: 18, ring: 1 },
  { name: "Slack", icon: Hash, angle: 40, ring: 0 },
  { name: "Gmail", icon: Mail, angle: 70, ring: 1 },
  { name: "Messages", icon: MessageSquare, angle: 95, ring: 0 },
  { name: "Calendar", icon: CalendarDays, angle: 118, ring: 1 },
  { name: "Zapier", icon: Zap, angle: 142, ring: 0 },
  { name: "Meet", icon: Video, angle: 165, ring: 1 },
];

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: "laura",
    company: { name: "Laura", icon: Circle },
    summary:
      "Laura increased client retention by 35% with a more structured workflow.",
    accent: "purple",
  },
  {
    id: "nextwave",
    company: { name: "NextWave", icon: Orbit },
    summary: "NextWave cut customer onboarding time by 40% with streamlined tools.",
    accent: "blue",
  },
  {
    id: "spectrum",
    company: { name: "Spectrum", icon: AudioWaveform },
    summary:
      "Spectrum doubled online orders within six months of launching on the platform.",
    accent: "lime",
  },
];
