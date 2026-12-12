import type { Metadata } from "next";

import { AcceptInvite } from "@/components/auth/AcceptInvite";
import { SITE } from "@/constants/site";

export const metadata: Metadata = {
  title: `Accept invitation · ${SITE.name}`,
  // Invitation links are private.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function InvitePage() {
  return <AcceptInvite />;
}
