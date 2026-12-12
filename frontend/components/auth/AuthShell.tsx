import { Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Container } from "@/components/common/Container";
import { DecorShape } from "@/components/common/DecorShape";
import { Logo } from "@/components/common/Logo";
import { Mascot } from "@/components/common/Mascot";
import { StarRating } from "@/components/common/StarRating";
import { cn } from "@/lib/utils";

/** Input styling for auth forms: soft grey fields like the marketing site's surfaces. */
export const AUTH_INPUT =
  "h-11 rounded-xl border-transparent bg-surface px-3.5 transition-colors hover:bg-surface-strong focus-visible:bg-white focus-visible:border-ring";

type AsideContent = {
  title: ReactNode;
  description: string;
  points: string[];
};

type AuthShellProps = {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Text under the form, e.g. "Already have an account? Log in". */
  footer?: ReactNode;
  /** Pill link in the top bar, e.g. "Log in" on the signup page. */
  topAction?: ReactNode;
  /** Brand panel shown beside the form on large screens. */
  aside: AsideContent;
  /** Gives the form more room (multi-step signup with plan cards). */
  wide?: boolean;
};

/**
 * Split layout shared by login, signup and invite pages, in the same visual
 * language as the home page: white canvas, big light headings, floating 3D
 * shapes and the lime mascot on a soft surface panel.
 */
export function AuthShell({ title, description, children, footer, topAction, aside, wide }: AuthShellProps) {
  return (
    <div className="flex min-h-svh flex-col overflow-x-clip bg-background">
      <header>
        <Container className="flex h-16 items-center justify-between gap-4">
          <Logo />
          {topAction}
        </Container>
      </header>

      <Container
        className={cn(
          "grid flex-1 items-stretch gap-10 pt-4 pb-10 lg:gap-14 lg:pb-16",
          wide ? "lg:grid-cols-[0.85fr_1.15fr]" : "lg:grid-cols-2",
        )}
      >
        <BrandPanel {...aside} />

        <main className="relative flex flex-col justify-center">
          {/* A few shapes on small screens, where the brand panel is hidden */}
          <DecorShape variant="orb" float="slow" className="top-0 right-4 lg:hidden" />
          <DecorShape variant="diamond" rotate={45} className="top-16 right-16 hidden opacity-80 sm:block lg:hidden" />

          <div className={cn("relative w-full", wide ? "max-w-2xl" : "max-w-md", "mx-auto lg:mx-0")}>
            <div className="mb-8 space-y-3">
              <h1 className="text-3xl leading-[1.1] font-normal text-balance text-ink sm:text-4xl">{title}</h1>
              {description && <p className="text-sm leading-relaxed text-ink-muted sm:text-base">{description}</p>}
            </div>
            {children}
            {footer && <div className="mt-8 text-sm text-ink-muted">{footer}</div>}
          </div>
        </main>
      </Container>
    </div>
  );
}

function BrandPanel({ title, description, points }: AsideContent) {
  return (
    <aside className="relative hidden min-h-[36rem] flex-col justify-between overflow-hidden rounded-3xl bg-surface p-10 lg:flex">
      <DecorShape variant="orb" float="slow" className="top-10 right-16" />
      <DecorShape variant="blob" rotate={-18} className="top-28 right-8" />
      <DecorShape variant="cone" rotate={20} float="slow" className="right-24 bottom-40" />
      <DecorShape variant="diamond" rotate={45} className="bottom-16 left-1/2" />
      <DecorShape variant="pill" rotate={10} float="slow" className="-bottom-4 right-6 opacity-90" />

      <div className="relative space-y-6">
        <Mascot float className="size-20 -rotate-12" />
        <StarRating label="Loved by 1000+ service businesses" />
      </div>

      <div className="relative max-w-sm space-y-5">
        <h2 className="text-4xl leading-[1.1] font-normal text-balance text-ink">{title}</h2>
        <p className="text-sm leading-relaxed text-ink-muted">{description}</p>
        <ul className="space-y-2.5">
          {points.map((point) => (
            <li key={point} className="flex items-center gap-2.5 text-sm text-ink">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-brand-lime">
                <Check className="size-3" aria-hidden />
              </span>
              {point}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

/** Error banner for form-level errors returned by the API. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-600">
      {message}
    </p>
  );
}

/** Secondary pill link for the top bar, matching the home page's "Login" button. */
export function TopBarLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex h-9 items-center rounded-full bg-secondary px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-strong focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {children}
    </Link>
  );
}
