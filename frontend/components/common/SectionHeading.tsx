import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SectionHeadingProps = {
  title: ReactNode;
  /** Optional trailing text rendered in a muted tone, e.g. "Stories from real businesses." */
  mutedTitle?: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  as?: "h1" | "h2";
  className?: string;
};

export function SectionHeading({
  title,
  mutedTitle,
  description,
  align = "center",
  as: Heading = "h2",
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        align === "center" ? "items-center text-center" : "items-start",
        className,
      )}
    >
      <Heading
        className={cn(
          "font-normal text-balance leading-[1.1]",
          Heading === "h1"
            ? "max-w-3xl text-4xl sm:text-5xl md:text-[3.5rem]"
            : "max-w-2xl text-3xl sm:text-4xl md:text-[2.75rem]",
        )}
      >
        {title}
        {mutedTitle && <span className="text-ink-subtle"> {mutedTitle}</span>}
      </Heading>
      {description && (
        <p className="max-w-lg text-sm leading-relaxed text-ink-muted sm:text-base">
          {description}
        </p>
      )}
    </div>
  );
}
