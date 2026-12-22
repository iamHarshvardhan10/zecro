import type { Metadata } from "next";
import { Suspense } from "react";

import { AcceptInvite } from "@/components/auth/AcceptInvite";
import { SITE } from "@/constants/site";

export const metadata: Metadata = {
  title: `Accept invitation · ${SITE.name}`,
  // Invitation links are private.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function InvitePage() {
  // AcceptInvite reads the token from the URL (useParams), which is only known at request time.
  return (
    <Suspense>
      <AcceptInvite />
    </Suspense>
  );
}
