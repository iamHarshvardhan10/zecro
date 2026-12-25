import type { FooterColumn, NavLink } from "@/types";

export const SITE = {
  name: "Zecroo",
  tagline: "All-in-one software for service businesses",
  description:
    "All-in-one software for modern service businesses: projects, clients, and billing, all in one place.",
  copyrightYear: 2026,
} as const;

export const NAV_LINKS: NavLink[] = [
  { label: "Product", href: "#product" },
  { label: "Case studies", href: "#case-studies" },
  { label: "Pricing", href: "#pricing" },
  { label: "Blog", href: "#blog" },
  { label: "About", href: "#about" },
  { label: "Contact", href: "#contact" },
];

export const FOOTER_COLUMNS: FooterColumn[] = [
  {
    title: "Product",
    links: [
      { label: "CRM", href: "#product" },
      { label: "Invoicing", href: "#product" },
      { label: "Scheduling", href: "#product" },
      { label: "Proposals", href: "#product" },
      { label: "Tasks", href: "#product" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Case Studies", href: "#case-studies" },
      { label: "Pricing", href: "#pricing" },
      { label: "Blog", href: "#blog" },
      { label: "About", href: "#about" },
      { label: "Contact", href: "#contact" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Terms of services", href: "#" },
      { label: "Privacy policy", href: "#" },
      { label: "404", href: "/404" },
    ],
  },
];

/** Side panel of the forgot / reset password pages. */
export const PASSWORD_ASIDE = {
  title: "Back to work in a minute",
  description: "Choose a new password and pick up where you left off.",
  points: ["The link works once, for one hour", "Other devices are signed out", "Your work stays exactly as it was"],
};
