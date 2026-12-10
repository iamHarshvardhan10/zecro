"use client";

import { useState } from "react";

import { Container } from "@/components/common/Container";
import { Reveal } from "@/components/common/Reveal";
import { SectionHeading } from "@/components/common/SectionHeading";
import { Button } from "@/components/ui/button";
import { SITE } from "@/constants/site";
import {
  TESTIMONIALS,
  TESTIMONIALS_INITIAL_COUNT,
} from "@/constants/content";

import { TestimonialCard } from "./TestimonialCard";

export function TestimonialsSection() {
  // Purely local UI state: nothing else on the page cares about it, so it
  // doesn't belong in Redux.
  const [showAll, setShowAll] = useState(false);

  const visible = showAll
    ? TESTIMONIALS
    : TESTIMONIALS.slice(0, TESTIMONIALS_INITIAL_COUNT);
  const hasMore = TESTIMONIALS.length > TESTIMONIALS_INITIAL_COUNT;

  return (
    <section className="py-16 sm:py-24">
      <Container className="flex flex-col items-center gap-12">
        <SectionHeading
          title={
            <>
              Real feedback from <br className="hidden sm:block" />
              customers using {SITE.name}
            </>
          }
        />

        <ul className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((testimonial, index) => (
            <li key={testimonial.id}>
              <Reveal delay={(index % 3) * 80} className="h-full">
                <TestimonialCard testimonial={testimonial} />
              </Reveal>
            </li>
          ))}
        </ul>

        {hasMore && (
          <Button
            variant="secondary"
            size="lg"
            className="rounded-full px-4"
            onClick={() => setShowAll((prev) => !prev)}
          >
            {showAll ? "Show fewer stories" : "See customer stories"}
          </Button>
        )}
      </Container>
    </section>
  );
}
