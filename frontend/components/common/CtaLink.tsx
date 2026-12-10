import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type CtaLinkProps = {
  href?: string;
  children?: ReactNode;
  /** `solid` = dark pill (primary CTA), `ghost` = text with arrow badge. */
  variant?: "solid" | "ghost";
  className?: string;
};

/**
 * The "Try for free" style call-to-action used across the page:
 * a round arrow badge followed by a label.
 */
export function CtaLink({
  href = "#get-started",
  children = "Try for free",
  variant = "solid",
  className,
}: CtaLinkProps) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-2 rounded-full text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        variant === "solid" &&
          "bg-ink py-1.5 pr-4 pl-1.5 text-white hover:bg-ink/85",
        variant === "ghost" && "text-ink hover:text-ink-muted",
        className,
      )}
    >
      <span
        className={cn(
          "grid size-6 place-items-center rounded-full transition-transform group-hover:translate-x-0.5",
          variant === "solid" ? "bg-white text-ink" : "bg-ink text-white",
        )}
      >
        <ArrowRight className="size-3.5" aria-hidden />
      </span>
      {children}
    </Link>
  );
}
