import Link from "next/link";

import { ACCENT_STYLES } from "@/constants/accents";
import { cn } from "@/lib/utils";
import type { CaseStudy } from "@/types";

export function CaseStudyCard({ caseStudy }: { caseStudy: CaseStudy }) {
  const { company, summary, accent } = caseStudy;
  const Icon = company.icon;

  return (
    <Link
      href={`#case-${caseStudy.id}`}
      className="group flex h-full min-h-80 flex-col justify-between overflow-hidden rounded-2xl border border-border bg-surface/50 p-5 transition-shadow hover:shadow-lg"
    >
      <div className="flex items-center gap-2 text-ink">
        <Icon className="size-5" aria-hidden />
        <span className="font-medium tracking-tight">{company.name}</span>
      </div>

      <div className="space-y-4">
        <span
          aria-hidden
          className={cn(
            "block h-1 w-10 rounded-full transition-all duration-300 group-hover:w-20",
            ACCENT_STYLES[accent].solid,
          )}
        />
        <p className="text-sm leading-relaxed text-ink-subtle transition-colors group-hover:text-ink-muted">
          {summary}
        </p>
      </div>
    </Link>
  );
}
