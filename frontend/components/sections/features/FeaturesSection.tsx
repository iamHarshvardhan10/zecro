import { Container } from "@/components/common/Container";
import { Reveal } from "@/components/common/Reveal";
import { SectionHeading } from "@/components/common/SectionHeading";
import { FEATURES } from "@/constants/content";

import { FeatureCard } from "./FeatureCard";

export function FeaturesSection() {
  return (
    <section className="py-16 sm:py-24">
      <Container className="space-y-10">
        <SectionHeading
          align="left"
          title={
            <>
              Manage your business <br className="hidden sm:block" />
              with clarity and control
            </>
          }
        />

        <div className="space-y-6">
          {FEATURES.map((feature) => (
            <Reveal key={feature.id}>
              <FeatureCard feature={feature} />
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}
