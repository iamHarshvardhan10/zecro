import type { Metadata } from "next";

import { AuthShell, TopBarLink } from "@/components/auth/AuthShell";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { PASSWORD_ASIDE, SITE } from "@/constants/site";

export const metadata: Metadata = { title: `Forgot password · ${SITE.name}` };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Forgot your password?"
      description="Enter your work email and we’ll send you a link to choose a new one."
      topAction={<TopBarLink href="/login">Log in</TopBarLink>}
      aside={PASSWORD_ASIDE}
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
