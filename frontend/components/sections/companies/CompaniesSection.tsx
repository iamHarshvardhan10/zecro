import { Container } from "@/components/common/Container";
import { COMPANIES } from "@/constants/content";

export function CompaniesSection() {
  return (
    <section className="py-16 sm:py-20">
      <Container className="flex flex-col items-center gap-10">
        <p className="text-sm text-ink-muted">100+ Companies Using Our Service</p>

        <ul className="grid w-full max-w-3xl grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4">
          {COMPANIES.map(({ name, icon: Icon }) => (
            <li
              key={name}
              className="flex items-center justify-center gap-2 text-ink opacity-80 transition-opacity hover:opacity-100"
            >
              <Icon className="size-5" aria-hidden />
              <span className="text-base font-medium tracking-tight">{name}</span>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
