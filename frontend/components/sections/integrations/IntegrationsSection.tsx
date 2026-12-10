import { Container } from "@/components/common/Container";
import { CtaLink } from "@/components/common/CtaLink";
import { Mascot } from "@/components/common/Mascot";
import { SectionHeading } from "@/components/common/SectionHeading";
import { INTEGRATIONS } from "@/constants/content";

/** Orbit radii as a % of the arc container width. */
const RING_RADIUS = [32, 46] as const;

/**
 * Converts an angle on the upper half-circle into left/top percentages
 * relative to a container whose aspect ratio is 2:1.
 */
function toPosition(angle: number, radius: number) {
  const radians = (angle * Math.PI) / 180;
  return {
    left: `${50 - Math.cos(radians) * radius}%`,
    top: `${100 - Math.sin(radians) * radius * 2}%`,
  };
}

export function IntegrationsSection() {
  return (
    <section className="pt-16 sm:pt-24">
      <Container className="flex flex-col items-center gap-6">
        <SectionHeading
          title={
            <>
              Work smarter by keeping <br className="hidden sm:block" />
              everything in one place
            </>
          }
        />
        <CtaLink />

        <div className="relative mt-10 aspect-[2/1] w-full max-w-4xl overflow-hidden">
          {/* Soft dome backdrop */}
          <span
            aria-hidden
            className="absolute bottom-0 left-0 aspect-square w-full translate-y-1/2 rounded-full bg-gradient-to-b from-surface to-white"
          />

          {/* Concentric arcs */}
          {RING_RADIUS.map((radius) => (
            <span
              key={radius}
              aria-hidden
              className="absolute bottom-0 left-1/2 aspect-square -translate-x-1/2 translate-y-1/2 rounded-full border border-border"
              style={{ width: `${radius * 2}%` }}
            />
          ))}

          <ul>
            {INTEGRATIONS.map(({ name, icon: Icon, angle, ring }) => (
              <li
                key={name}
                title={name}
                className="absolute grid size-9 -translate-1/2 place-items-center rounded-full bg-white shadow-md sm:size-11"
                style={toPosition(angle, RING_RADIUS[ring])}
              >
                <Icon className="size-4 text-ink sm:size-5" aria-hidden />
                <span className="sr-only">{name}</span>
              </li>
            ))}
          </ul>

          <Mascot float className="absolute bottom-0 left-1/2 size-20 -translate-x-1/2 sm:size-28" />
        </div>
      </Container>
    </section>
  );
}
