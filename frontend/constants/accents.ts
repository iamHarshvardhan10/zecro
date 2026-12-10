import type { Accent } from "@/types";

/**
 * Tailwind class sets for each accent colour.
 * Kept as full literal strings so Tailwind can detect them at build time.
 */
export const ACCENT_STYLES: Record<
  Accent,
  { solid: string; soft: string; panel: string; text: string }
> = {
  purple: {
    solid: "bg-brand-purple",
    soft: "bg-brand-purple-soft",
    panel: "bg-gradient-to-br from-brand-purple-soft via-[#e2c6fb] to-brand-purple",
    text: "text-[#8a4fd1]",
  },
  blue: {
    solid: "bg-brand-blue",
    soft: "bg-brand-blue-soft",
    panel: "bg-gradient-to-br from-brand-blue-soft via-[#cfe2fd] to-brand-blue",
    text: "text-[#3d7ad6]",
  },
  lime: {
    solid: "bg-brand-lime",
    soft: "bg-brand-lime-soft",
    panel: "bg-gradient-to-br from-brand-lime-soft via-[#e6f8a6] to-brand-lime",
    text: "text-[#6c8a10]",
  },
};
