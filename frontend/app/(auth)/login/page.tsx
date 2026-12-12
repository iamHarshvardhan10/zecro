import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthShell, TopBarLink } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { SITE } from "@/constants/site";

export const metadata: Metadata = { title: `Log in · ${SITE.name}` };

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      description={`Log in to your ${SITE.name} workspace.`}
      topAction={<TopBarLink href="/signup">Create organization</TopBarLink>}
      aside={{
        title: "Everything your business runs on, in one place",
        description: "Pick up right where you left off: clients, projects, invoices and your team.",
        points: ["CRM, projects & tasks", "Invoices, proposals & scheduling", "Finance, inventory & HR"],
      }}
      footer={
        <>
          New to {SITE.name}?{" "}
          <Link href="/signup" className="font-medium text-ink underline underline-offset-4">
            Create your organization
          </Link>
        </>
      }
    >
      {/* LoginForm reads ?next=, which needs a Suspense boundary. */}
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
