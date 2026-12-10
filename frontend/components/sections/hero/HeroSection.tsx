import Link from "next/link";

import { Container } from "@/components/common/Container";
import { CtaLink } from "@/components/common/CtaLink";
import { DecorShape } from "@/components/common/DecorShape";
import { Mascot } from "@/components/common/Mascot";
import { SectionHeading } from "@/components/common/SectionHeading";
import { StarRating } from "@/components/common/StarRating";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function HeroSection() {
  return (
    <section className="relative pt-16 pb-12 sm:pt-24">
      {/* Floating decorations */}
      <DecorShape variant="orb" className="top-4 left-1/2 -translate-x-1/2" float="slow" />
      <Mascot float className="absolute top-20 left-[6%] hidden size-20 -rotate-12 sm:block lg:left-[18%]" />
      <DecorShape variant="blob" rotate={-18} className="top-24 right-[6%] hidden sm:block lg:right-[18%]" />
      <DecorShape variant="cone" rotate={20} float="slow" className="top-64 right-[10%] hidden md:block lg:right-[24%]" />
      <DecorShape variant="diamond" rotate={45} className="top-72 left-[12%] hidden md:block lg:left-[26%]" />

      <Container className="relative flex flex-col items-center gap-6 text-center">
        <StarRating label="1000+ Reviews" />

        <SectionHeading
          as="h1"
          title={
            <>
              Make running your <br className="hidden sm:block" />
              service business fun again
            </>
          }
          description="All-in-one software for modern service businesses: projects, clients, and billing, all in one place."
        />

        <div className="flex flex-wrap items-center justify-center gap-3">
          <CtaLink />
          <Link
            href="#contact"
            className={cn(
              buttonVariants({ variant: "secondary", size: "lg" }),
              "rounded-full px-4",
            )}
          >
            Contact us
          </Link>
        </div>
      </Container>
    </section>
  );
}
