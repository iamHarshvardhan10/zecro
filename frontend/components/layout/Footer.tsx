import Link from "next/link";

import { Container } from "@/components/common/Container";
import { Logo } from "@/components/common/Logo";
import { SOCIAL_LINKS } from "@/components/common/SocialIcons";
import { FOOTER_COLUMNS, SITE } from "@/constants/site";

export function Footer() {
  return (
    <footer id="contact" className="pb-8">
      <Container>
        <div className="rounded-3xl border border-border bg-white p-8 sm:p-10">
          <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
            <div className="flex flex-col justify-between gap-8">
              <Logo />
              <ul className="flex items-center gap-4">
                {SOCIAL_LINKS.map(({ label, href, icon: Icon }) => (
                  <li key={label}>
                    <Link
                      href={href}
                      aria-label={label}
                      className="text-ink-muted transition-colors hover:text-ink"
                    >
                      <Icon className="size-4" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {FOOTER_COLUMNS.map((column) => (
              <div key={column.title}>
                <h3 className="mb-4 text-sm font-medium text-ink-subtle">
                  {column.title}
                </h3>
                <ul className="space-y-2.5">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-sm text-ink transition-colors hover:text-ink-muted"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-6 text-xs text-ink-muted">
          © {SITE.copyrightYear} {SITE.name}. All rights reserved.
        </p>
      </Container>
    </footer>
  );
}
