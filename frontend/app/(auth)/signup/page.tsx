import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell, TopBarLink } from "@/components/auth/AuthShell";
import { SignupWizard } from "@/components/auth/SignupWizard";
import { SITE } from "@/constants/site";

export const metadata: Metadata = { title: `Create your organization · ${SITE.name}` };

export default function SignupPage() {
  return (
    <AuthShell
      wide
      title="Create your organization"
      description="Set up your workspace in a minute, then invite your team."
      topAction={<TopBarLink href="/login">Log in</TopBarLink>}
      aside={{
        title: "Make running your service business fun again",
        description: SITE.description,
        points: ["Free for up to 5 members", "Invite your team with custom roles", "Upgrade any time as you grow"],
      }}
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-ink underline underline-offset-4">
            Log in
          </Link>
        </>
      }
    >
      <SignupWizard />
    </AuthShell>
  );
}
