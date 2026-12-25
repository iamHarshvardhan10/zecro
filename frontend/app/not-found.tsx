import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/common/Logo";
import { Mascot } from "@/components/common/Mascot";
import { buttonVariants } from "@/components/ui/button";
import { SITE } from "@/constants/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: `Page not found · ${SITE.name}` };

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      <Logo />
      <Mascot className="size-24" float />
      <h1 className="text-3xl text-ink">We can’t find that page</h1>
      <p className="max-w-sm text-sm text-ink-muted">The link may be wrong, or the page may have been moved or deleted.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/dashboard" className={cn(buttonVariants(), "rounded-full")}>
          Go to your dashboard
        </Link>
        <Link href="/" className={cn(buttonVariants({ variant: "outline" }), "rounded-full")}>
          Home page
        </Link>
      </div>
    </main>
  );
}
