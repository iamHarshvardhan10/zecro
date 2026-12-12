import { ArrowRight, Loader2 } from "lucide-react";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type CtaButtonProps = ComponentProps<"button"> & {
  /** Shows a spinner in the badge and disables the button. */
  loading?: boolean;
};

/**
 * Button version of <CtaLink>: the dark pill with a round arrow badge used for
 * the primary action on the marketing site, for form submits.
 */
export function CtaButton({ loading, disabled, className, children, type = "button", ...props }: CtaButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "group inline-flex h-11 items-center justify-center gap-2 rounded-full bg-ink py-1.5 pr-5 pl-1.5 text-sm font-medium text-white transition-colors outline-none hover:bg-ink/85 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-ink transition-transform group-hover:translate-x-0.5">
        {loading ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <ArrowRight className="size-4" aria-hidden />
        )}
      </span>
      {children}
    </button>
  );
}
