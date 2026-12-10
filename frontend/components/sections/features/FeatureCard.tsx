import { CtaLink } from "@/components/common/CtaLink";
import { MOCKUP_REGISTRY } from "@/components/mockups";
import { ACCENT_STYLES } from "@/constants/accents";
import { PRODUCT_TAB_MAP } from "@/constants/content";
import { cn } from "@/lib/utils";
import type { Feature } from "@/types";

export function FeatureCard({ feature }: { feature: Feature }) {
  const Mockup = MOCKUP_REGISTRY[feature.mockup];

  return (
    <article className="grid overflow-hidden rounded-3xl bg-surface md:grid-cols-2">
      <div className="flex flex-col gap-6 p-6 sm:p-10">
        <div className="space-y-3">
          <h3 className="text-2xl font-normal sm:text-3xl">{feature.title}</h3>
          <p className="max-w-sm text-sm leading-relaxed text-ink-muted">
            {feature.description}
          </p>
        </div>

        <ul className="space-y-2">
          {feature.modules.map((moduleId) => {
            const { label, icon: Icon } = PRODUCT_TAB_MAP[moduleId];
            return (
              <li key={moduleId} className="flex items-center gap-2 text-xs text-ink">
                <span className="grid size-6 place-items-center rounded-md border border-border bg-white">
                  <Icon className="size-3.5" aria-hidden />
                </span>
                {label}
              </li>
            );
          })}
        </ul>

        <CtaLink variant="ghost" className="mt-auto" />
      </div>

      <div
        className={cn(
          // Mockup bleeds off the bottom-right edge, like the reference design
          "flex items-end pt-8 pl-8 sm:pt-12 sm:pl-12 *:w-full *:rounded-r-none *:rounded-b-none",
          ACCENT_STYLES[feature.accent].panel,
        )}
      >
        <Mockup />
      </div>
    </article>
  );
}
