import type { LucideIcon } from "lucide-react";

export type NavLink = {
  label: string;
  href: string;
};

export type FooterColumn = {
  title: string;
  links: NavLink[];
};

/** Accent colours available to cards, panels and icons. */
export type Accent = "purple" | "blue" | "lime";

export type ProductTabId =
  | "crm"
  | "invoicing"
  | "scheduling"
  | "proposals"
  | "tasks";

export type ProductTab = {
  id: ProductTabId;
  label: string;
  icon: LucideIcon;
};

export type Benefit = {
  title: string;
  description: string;
  accent: Accent;
};

export type Company = {
  name: string;
  icon: LucideIcon;
};

export type MockupId = "taskBoard" | "projects" | "dashboard";

export type Feature = {
  id: string;
  title: string;
  description: string;
  modules: ProductTabId[];
  accent: Accent;
  mockup: MockupId;
};

export type Testimonial = {
  id: string;
  quote: string;
  name: string;
  role: string;
};

export type CaseStudy = {
  id: string;
  company: Company;
  summary: string;
  accent: Accent;
};

export type Integration = {
  name: string;
  icon: LucideIcon;
  /** Position on the orbit, in degrees (0 = left, 180 = right). */
  angle: number;
  /** Orbit ring index, 0 = inner. */
  ring: 0 | 1;
};

export type StatusTone =
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "blue"
  | "neutral";
