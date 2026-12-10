import { Container } from "@/components/common/Container";
import { CtaLink } from "@/components/common/CtaLink";
import { DecorShape } from "@/components/common/DecorShape";
import { Mascot } from "@/components/common/Mascot";
import { SectionHeading } from "@/components/common/SectionHeading";
import { SITE } from "@/constants/site";

export function CtaSection() {
  return (
    <section id="get-started" className="relative py-24 sm:py-32">
      <DecorShape variant="diamond" rotate={45} className="top-24 left-[14%] hidden opacity-70 sm:block lg:left-[24%]" />
      <DecorShape variant="orb" float="slow" className="top-32 right-[20%] hidden sm:block lg:right-[30%]" />
      <DecorShape variant="cone" rotate={-25} className="right-[8%] bottom-28 hidden md:block lg:right-[18%]" />
      <DecorShape variant="pill" rotate={10} float="slow" className="bottom-6 left-[16%] hidden md:block lg:left-[26%]" />

      <Container className="relative flex flex-col items-center gap-6">
        <Mascot float className="size-20" />
        <SectionHeading
          title="Streamline your business"
          description={`Start using ${SITE.name} today and take your business to the next level.`}
        />
        <CtaLink>Let&apos;s get started</CtaLink>
      </Container>
    </section>
  );
}
