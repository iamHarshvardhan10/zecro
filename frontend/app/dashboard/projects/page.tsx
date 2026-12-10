import type { Metadata } from "next";

import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { ProjectsView } from "@/components/dashboard/modules/projects/ProjectsView";
import { PROJECTS } from "@/data/mock/work";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  // Read-only data is loaded on the server and passed down; swap for a real fetch later.
  return (
    <>
      <PageHeader
        title="Projects"
        description="Track delivery, budgets and timelines for every client project."
      />
      <ProjectsView projects={PROJECTS} />
    </>
  );
}
