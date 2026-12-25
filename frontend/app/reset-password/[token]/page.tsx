import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthShell, TopBarLink } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { PASSWORD_ASIDE, SITE } from "@/constants/site";

export const metadata: Metadata = {
  title: `Reset password · ${SITE.name}`,
  // Reset links are private.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Choose a new password"
      description="You’ll be signed out on all your devices."
      topAction={<TopBarLink href="/login">Log in</TopBarLink>}
      aside={PASSWORD_ASIDE}
    >
      {/* ResetPasswordForm reads the token from the URL, which is only known at request time. */}
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
