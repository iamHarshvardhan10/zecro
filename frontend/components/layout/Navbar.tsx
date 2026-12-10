"use client";

import Link from "next/link";

import { Container } from "@/components/common/Container";
import { CtaLink } from "@/components/common/CtaLink";
import { Logo } from "@/components/common/Logo";
import { buttonVariants } from "@/components/ui/button";
import { NAV_LINKS } from "@/constants/site";
import { useScrolled } from "@/hooks/useScrolled";
import { cn } from "@/lib/utils";

import { MobileNav } from "./MobileNav";

export function Navbar() {
  const isScrolled = useScrolled();

  return (
    <header
      className={cn(
        "sticky top-0 z-40 transition-all duration-300",
        isScrolled
          ? "border-b border-border/60 bg-white/80 backdrop-blur-md"
          : "border-b border-transparent bg-transparent",
      )}
    >
      <Container className="flex h-16 items-center justify-between gap-6">
        <Logo />

        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex items-center gap-6">
            {NAV_LINKS.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href}
                  className="text-sm text-ink transition-colors hover:text-ink-muted"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/dashboard"
            className={cn(
              buttonVariants({ variant: "secondary", size: "lg" }),
              "rounded-full px-4",
            )}
          >
            Login
          </Link>
          <CtaLink />
        </div>

        <MobileNav />
      </Container>
    </header>
  );
}
