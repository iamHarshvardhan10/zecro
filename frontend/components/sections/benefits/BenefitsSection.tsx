import { Container } from "@/components/common/Container";
import { Reveal } from "@/components/common/Reveal";
import { InvoiceMock } from "@/components/mockups";
import { BENEFITS } from "@/constants/content";

import { BenefitCard } from "./BenefitCard";

export function BenefitsSection() {
  const [saveTime, winClients, stayInControl] = BENEFITS;

  return (
    <section className="py-6">
      <Container>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Reveal>
            <BenefitCard benefit={saveTime} />
          </Reveal>
          <Reveal delay={100}>
            <BenefitCard benefit={winClients} />
          </Reveal>

          {/* The last benefit is wider and carries an invoice preview */}
          <Reveal delay={200} className="sm:col-span-2">
            <div className="grid h-full gap-4 overflow-hidden rounded-2xl bg-surface sm:grid-cols-2">
              <BenefitCard benefit={stayInControl} className="rounded-none" />
              <div className="hidden items-end bg-gradient-to-br from-brand-lime-soft to-brand-lime pt-6 pl-6 sm:flex">
                <InvoiceMock className="w-full rounded-r-none rounded-bl-none" />
              </div>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
