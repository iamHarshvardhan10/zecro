import Link from "next/link";

import { Container } from "@/components/common/Container";
import { Reveal } from "@/components/common/Reveal";
import { SectionHeading } from "@/components/common/SectionHeading";
import { buttonVariants } from "@/components/ui/button";
import { CASE_STUDIES } from "@/constants/content";
import { SITE } from "@/constants/site";
import { cn } from "@/lib/utils";

import { CaseStudyCard } from "./CaseStudyCard";

export function CaseStudiesSection() {
  return (
    <section id="case-studies" className="py-16 sm:py-24">
      <Container className="space-y-10">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <SectionHeading
            align="left"
            title={`Growing stronger with ${SITE.name}.`}
            mutedTitle="Stories from real businesses."
          />
          <Link
            href="#case-studies"
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "shrink-0 rounded-full px-4",
            )}
          >
            View more cases
          </Link>
        </div>

        <ul className="grid gap-4 md:grid-cols-3">
          {CASE_STUDIES.map((caseStudy, index) => (
            <li key={caseStudy.id}>
              <Reveal delay={index * 100} className="h-full">
                <CaseStudyCard caseStudy={caseStudy} />
              </Reveal>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
