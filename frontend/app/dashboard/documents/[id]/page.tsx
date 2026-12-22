import type { Metadata } from "next";

import { DocumentStudio } from "@/components/dashboard/modules/documents/editor/DocumentStudio";

export const metadata: Metadata = { title: "Document" };

export default function DocumentPage() {
  return <DocumentStudio kind="document" />;
}
