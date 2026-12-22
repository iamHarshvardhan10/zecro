import type { Metadata } from "next";

import { DocumentStudio } from "@/components/dashboard/modules/documents/editor/DocumentStudio";

export const metadata: Metadata = { title: "Template designer" };

export default function TemplatePage() {
  return <DocumentStudio kind="template" />;
}
