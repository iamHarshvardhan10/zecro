import Link from "next/link";

import { SITE } from "@/constants/site";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        "text-lg font-semibold tracking-tight text-ink transition-opacity hover:opacity-80",
        className,
      )}
    >
      {SITE.name}
    </Link>
  );
}
