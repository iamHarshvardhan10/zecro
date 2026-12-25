import type { Metadata } from "next";

import { SITE } from "@/constants/site";

export const metadata: Metadata = {
  title: { template: `%s · ${SITE.name} admin`, default: `${SITE.name} admin` },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return children;
}
