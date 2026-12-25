"use client";

import { AlertTriangle, CircleCheck, FolderKanban, FolderPlus, Plus, Rocket, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PROJECT_STATUS } from "@/constants/dashboard/status";
import { useLinkParam } from "@/hooks/useLinkParam";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ProjectItem, ProjectList, ProjectStatus } from "@/types/projects";

import { ProjectCard } from "./ProjectCard";
import { ProjectDialog } from "./ProjectDialog";

type StatusFilter = "all" | ProjectStatus;
type GroupBy = "department" | "status" | "none";

const NO_DEPARTMENT = "No department";
const STATUS_ORDER: ProjectStatus[] = ["active", "planning", "on_hold", "completed"];

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

export function ProjectsView() {
  const [data, setData] = useState<ProjectList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [department, setDepartment] = useState<string>("all");
  const [groupBy, setGroupBy] = useState<GroupBy>("department");
  const [query, setQuery] = useState("");
  // ?project=… shows one project (search results).
  const [onlyId, setOnlyId] = useLinkParam("project");
  const [dialog, setDialog] = useState<{ open: boolean; project: ProjectItem | null; department?: string | null }>({
    open: false,
    project: null,
  });

  const load = useCallback(() => api.projects().then(setData, (err) => setError(errorMessage(err))), []);

  useEffect(() => {
    let cancelled = false;
    api.projects().then(
      (d) => !cancelled && setData(d),
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const projects = useMemo(() => data?.projects ?? [], [data]);
  const canManage = data?.canManage ?? false;

  // Departments that have projects, A–Z, with projects without one last.
  const departmentNames = useMemo(() => {
    const names = [...new Set(projects.map((p) => p.department ?? NO_DEPARTMENT))];
    return names.sort((a, b) => (a === NO_DEPARTMENT ? 1 : b === NO_DEPARTMENT ? -1 : a.localeCompare(b)));
  }, [projects]);

  const only = projects.find((p) => p.id === onlyId) ?? null;

  const visible = useMemo(() => {
    if (only) return [only];
    const q = query.trim().toLowerCase();
    return projects.filter(
      (p) =>
        (status === "all" || p.status === status) &&
        (department === "all" || (p.department ?? NO_DEPARTMENT) === department) &&
        (!q ||
          [p.name, p.client?.name, p.department, p.lead?.name, ...p.team.map((t) => t.name)].some((v) =>
            v?.toLowerCase().includes(q),
          )),
    );
  }, [projects, status, department, query, only]);

  const groups = useMemo(() => {
    if (groupBy === "none") return [{ key: "all", title: null as string | null, items: visible }];
    if (groupBy === "status") {
      return STATUS_ORDER.map((s) => ({ key: s, title: PROJECT_STATUS[s].label, items: visible.filter((p) => p.status === s) })).filter(
        (g) => g.items.length,
      );
    }
    return departmentNames
      .map((d) => ({ key: d, title: d, items: visible.filter((p) => (p.department ?? NO_DEPARTMENT) === d) }))
      .filter((g) => g.items.length);
  }, [groupBy, visible, departmentNames]);

  const count = (s: ProjectStatus) => projects.filter((p) => p.status === s).length;
  const overdue = projects.filter((p) => p.isOverdue).length;
  const realDepartments = departmentNames.filter((d) => d !== NO_DEPARTMENT).length;

  const openNew = (dept?: string | null) => setDialog({ open: true, project: null, department: dept });

  return (
    <>
      <PageHeader
        title="Projects"
        description="Every project in the organization, by department, with progress, team and timelines."
        actions={
          canManage && (
            <Button className="rounded-full" onClick={() => openNew(department === "all" || department === NO_DEPARTMENT ? null : department)}>
              <FolderPlus /> New project
            </Button>
          )
        }
      />

      {data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total projects"
            value={String(projects.length)}
            icon={FolderKanban}
            accent="purple"
            hint={`across ${realDepartments} department${realDepartments === 1 ? "" : "s"}`}
          />
          <StatCard label="Active" value={String(count("active"))} icon={Rocket} accent="blue" hint={`${count("planning")} in planning`} />
          <StatCard label="Completed" value={String(count("completed"))} icon={CircleCheck} accent="lime" />
          <StatCard
            label="Overdue"
            value={String(overdue)}
            icon={AlertTriangle}
            accent="purple"
            hint={overdue ? "past the due date" : "all on schedule"}
          />
        </div>
      ) : (
        !error && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
        )
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}
      {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}

      {only && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface px-4 py-2.5 text-sm text-ink">
          <span className="min-w-0 truncate">Showing “{only.name}” only</span>
          <Button size="sm" variant="outline" onClick={() => setOnlyId(null)}>
            Show all projects
          </Button>
        </div>
      )}

      {data && projects.length > 0 && !only && (
        <div className="space-y-3">
          {/* Department chips */}
          <div className="flex flex-wrap gap-2">
            {["all", ...departmentNames].map((d) => {
              const n = d === "all" ? projects.length : projects.filter((p) => (p.department ?? NO_DEPARTMENT) === d).length;
              const on = department === d;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDepartment(d)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs transition-colors",
                    on ? "border-ink bg-ink text-white" : "border-border text-ink-muted hover:text-ink",
                  )}
                >
                  {d === "all" ? "All departments" : d} <span className={on ? "text-white/70" : "text-ink-subtle"}>{n}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <FilterTabs<StatusFilter>
              value={status}
              onChange={setStatus}
              options={[
                { value: "all", label: "All", count: projects.length },
                ...STATUS_ORDER.map((s) => ({ value: s, label: PROJECT_STATUS[s].label, count: count(s) })),
              ]}
            />
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-9 items-center gap-2 rounded-lg border border-border px-3">
                <Search className="size-3.5 text-ink-subtle" aria-hidden />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search projects, clients, people"
                  aria-label="Search projects"
                  className="w-56 bg-transparent text-sm outline-none placeholder:text-ink-subtle"
                />
              </div>
              <FilterTabs<GroupBy>
                value={groupBy}
                onChange={setGroupBy}
                options={[
                  { value: "department", label: "By department" },
                  { value: "status", label: "By status" },
                  { value: "none", label: "No grouping" },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {!data ? (
        !error && <Skeleton className="h-64 w-full rounded-2xl" />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description={
            canManage
              ? "Create the first project and put it under a department like Design, Development or Digital."
              : "Projects your organization creates will show up here."
          }
          action={
            canManage && (
              <Button className="mt-2 rounded-full" onClick={() => openNew()}>
                <FolderPlus /> New project
              </Button>
            )
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState title="No projects match" description="Try another department, status or search." />
      ) : (
        <div className="space-y-8">
          {groups.map((group) => {
            const avg = Math.round(group.items.reduce((s, p) => s + p.progress, 0) / group.items.length);
            return (
              <section key={group.key} className="space-y-3">
                {group.title && (
                  <div className="flex items-end justify-between gap-3 border-b border-border pb-2">
                    <div>
                      <h2 className="text-lg font-normal text-ink">{group.title}</h2>
                      <p className="text-xs text-ink-muted">
                        {group.items.length} project{group.items.length === 1 ? "" : "s"} · {avg}% average progress
                      </p>
                    </div>
                    {canManage && groupBy === "department" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openNew(group.key === NO_DEPARTMENT ? null : group.key)}
                      >
                        <Plus /> Add to {group.key === NO_DEPARTMENT ? "list" : group.title}
                      </Button>
                    )}
                  </div>
                )}
                <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {group.items.map((project) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      showDepartment={groupBy !== "department"}
                      onOpen={canManage ? (p) => setDialog({ open: true, project: p }) : undefined}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {canManage && (
        <ProjectDialog
          open={dialog.open}
          onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
          project={dialog.project}
          departments={data?.departments ?? []}
          defaultDepartment={dialog.department}
          onSaved={(p, created) => {
            setNotice(created ? `"${p.name}" created.` : `"${p.name}" saved.`);
            setError(null);
            load();
          }}
          onDeleted={(p) => {
            setNotice(`"${p.name}" deleted.`);
            load();
          }}
        />
      )}
    </>
  );
}
