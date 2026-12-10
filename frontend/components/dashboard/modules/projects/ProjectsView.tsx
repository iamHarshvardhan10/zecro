"use client";

import { Activity, CircleCheck, FolderKanban, PiggyBank } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { PROJECT_STATUS } from "@/constants/dashboard/status";
import { formatCurrency } from "@/lib/format";
import type { Project, ProjectStatus } from "@/types/dashboard";

import { ProjectCard } from "./ProjectCard";

type Filter = "all" | ProjectStatus;

export function ProjectsView({ projects }: { projects: Project[] }) {
  const [filter, setFilter] = useState<Filter>("all");

  const visible = filter === "all" ? projects : projects.filter((p) => p.status === filter);
  const count = (status: ProjectStatus) => projects.filter((p) => p.status === status).length;
  const totalBudget = projects.reduce((sum, p) => sum + p.budget, 0);
  const totalSpent = projects.reduce((sum, p) => sum + p.spent, 0);
  const avgProgress = Math.round(projects.reduce((sum, p) => sum + p.progress, 0) / projects.length);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total projects" value={String(projects.length)} icon={FolderKanban} accent="purple" hint={`${count("active")} active`} />
        <StatCard label="Completed" value={String(count("completed"))} icon={CircleCheck} accent="lime" hint="this year" />
        <StatCard label="Average progress" value={`${avgProgress}%`} icon={Activity} accent="blue" hint="across all projects" />
        <StatCard label="Budget used" value={formatCurrency(totalSpent)} icon={PiggyBank} accent="purple" hint={`of ${formatCurrency(totalBudget)}`} />
      </div>

      <FilterTabs<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All", count: projects.length },
          ...(Object.keys(PROJECT_STATUS) as ProjectStatus[]).map((status) => ({
            value: status,
            label: PROJECT_STATUS[status].label,
            count: count(status),
          })),
        ]}
      />

      {visible.length === 0 ? (
        <EmptyState title="No projects here" description="Try another status filter." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </>
  );
}
