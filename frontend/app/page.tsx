import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { BenefitsSection } from "@/components/sections/benefits/BenefitsSection";
import { CaseStudiesSection } from "@/components/sections/case-studies/CaseStudiesSection";
import { CompaniesSection } from "@/components/sections/companies/CompaniesSection";
import { CtaSection } from "@/components/sections/cta/CtaSection";
import { FeaturesSection } from "@/components/sections/features/FeaturesSection";
import { HeroSection } from "@/components/sections/hero/HeroSection";
import { IntegrationsSection } from "@/components/sections/integrations/IntegrationsSection";
import { ProductPreviewSection } from "@/components/sections/product-preview/ProductPreviewSection";
import { TestimonialsSection } from "@/components/sections/testimonials/TestimonialsSection";

export default function HomePage() {
  return (
    <>
      <Navbar />
      <main className="flex-1 overflow-x-clip">
        <HeroSection />
        <ProductPreviewSection />
        <BenefitsSection />
        <CompaniesSection />
        <FeaturesSection />
        <TestimonialsSection />
        <IntegrationsSection />
        <CaseStudiesSection />
        <CtaSection />
      </main>
      <Footer />
    </>
  );
}
