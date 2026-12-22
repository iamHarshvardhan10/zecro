"use client";

import { Loader2, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ACCENT_STYLES } from "@/constants/accents";
import { PROJECT_STATUS } from "@/constants/dashboard/status";
import { ApiError, api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Accent } from "@/types";
import type { ProjectItem, ProjectMember, ProjectStatus } from "@/types/projects";

type ProjectDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The project to edit; null to add one. */
  project: ProjectItem | null;
  /** Suggested departments (Design, Development, Digital…). */
  departments: string[];
  /** Department to start a new project in (e.g. the group whose "Add" was clicked). */
  defaultDepartment?: string | null;
  /** Prefill for a new project, e.g. from a won deal in the CRM. */
  initial?: { name?: string; clientId?: string | null; dealId?: string | null; description?: string | null } | null;
  onSaved: (project: ProjectItem, created: boolean) => void;
  onDeleted: (project: ProjectItem) => void;
};

export function ProjectDialog(props: ProjectDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        {props.open && <ProjectForm key={props.project?.id ?? "new"} {...props} />}
      </DialogContent>
    </Dialog>
  );
}

const STATUS_OPTIONS = (Object.keys(PROJECT_STATUS) as ProjectStatus[]).map((s) => ({ value: s, label: PROJECT_STATUS[s].label }));
const ACCENTS: Accent[] = ["purple", "blue", "lime"];
const NO_LEAD = "none";
const NO_CLIENT = "";
const NEW_CLIENT = "__new";

function ProjectForm({ onOpenChange, project, departments, defaultDepartment, initial, onSaved, onDeleted }: ProjectDialogProps) {
  const [name, setName] = useState(project?.name ?? initial?.name ?? "");
  const [department, setDepartment] = useState(project?.department ?? defaultDepartment ?? "");
  const [clientId, setClientId] = useState(project?.client?.id ?? initial?.clientId ?? NO_CLIENT);
  const [newClientName, setNewClientName] = useState("");
  const [clients, setClients] = useState<{ id: string; name: string; status: string }[] | null>(null);
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? "planning");
  const [progress, setProgress] = useState(project?.progress ?? 0);
  const [startDate, setStartDate] = useState(project?.startDate ?? "");
  const [dueDate, setDueDate] = useState(project?.dueDate ?? "");
  const [leadId, setLeadId] = useState(project?.lead?.id ?? NO_LEAD);
  const [teamIds, setTeamIds] = useState<string[]>(project?.team.map((p) => p.id) ?? []);
  const [accent, setAccent] = useState<Accent>(project?.accent ?? "purple");
  const [description, setDescription] = useState(project?.description ?? initial?.description ?? "");

  const [members, setMembers] = useState<ProjectMember[] | null>(null);
  const [memberQuery, setMemberQuery] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState<"save" | "delete" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Clients from the CRM.
  useEffect(() => {
    let cancelled = false;
    api.projectClients().then(
      (list) => !cancelled && setClients(list),
      () => !cancelled && setClients([]),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.projectMembers().then(
      (list) => !cancelled && setMembers(list),
      () => !cancelled && setMembers([]),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const shownMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    const list = members ?? [];
    return q
      ? list.filter((m) => [m.name, m.department, m.designation].some((v) => v?.toLowerCase().includes(q)))
      : list;
  }, [members, memberQuery]);

  const toggleMember = (id: string) =>
    setTeamIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  // Pick everyone in the chosen department in one click.
  const departmentMembers = (members ?? []).filter(
    (m) => department.trim() && m.department?.toLowerCase() === department.trim().toLowerCase(),
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setErrors({ name: "Give the project a name" });
      return;
    }
    if (clientId === NEW_CLIENT && !newClientName.trim()) {
      setErrors({ newClientName: "Type the client’s name, or choose “No client”" });
      return;
    }
    setPending("save");
    setErrors({});
    setFormError(null);
    try {
      const input = {
        name: name.trim(),
        description: description.trim() || null,
        department: department.trim() || null,
        clientId: clientId === NEW_CLIENT || clientId === NO_CLIENT ? null : clientId,
        newClientName: clientId === NEW_CLIENT ? newClientName.trim() : null,
        ...(!project && initial?.dealId ? { dealId: initial.dealId } : {}),
        leadId: leadId === NO_LEAD ? null : leadId,
        teamIds,
        status,
        progress: status === "completed" ? 100 : progress,
        startDate: startDate || null,
        dueDate: dueDate || null,
        accent,
      };
      const saved = project ? await api.updateProject(project.id, input) : await api.createProject(input);
      onSaved(saved, !project);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(null);
    }
  };

  const remove = async () => {
    if (!project) return;
    setPending("delete");
    setFormError(null);
    try {
      await api.deleteProject(project.id);
      onDeleted(project);
      onOpenChange(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(null);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
        <DialogDescription>Everyone who can view projects sees it under its department.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="project-name" label="Project name" error={errors.name} className="sm:col-span-2">
          <Input
            id="project-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={150}
            placeholder="e.g. Acme website redesign"
            aria-invalid={!!errors.name}
            autoFocus
          />
        </FormField>

        <FormField id="project-department" label="Department" error={errors.department} hint="e.g. Design, Development, Digital">
          <Input
            id="project-department"
            list="project-departments"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            maxLength={100}
            placeholder="Choose or type a department"
          />
          <datalist id="project-departments">
            {departments.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </FormField>

        <FormField
          id="project-client"
          label="Client"
          error={errors.clientId}
          hint={project?.deal ? `From the deal “${project.deal.title}”` : !project && initial?.dealId ? "From the won deal" : "Clients come from the CRM"}
        >
          <SelectField
            id="project-client"
            value={clientId}
            onChange={setClientId}
            disabled={!clients}
            placeholder={clients ? "No client" : "Loading clients…"}
            options={[
              { value: NO_CLIENT, label: "No client (internal)" },
              ...(clients ?? [])
                .filter((c) => c.status !== "churned" || c.id === clientId)
                .map((c) => ({ value: c.id, label: c.status === "active" ? c.name : `${c.name} (${c.status})` })),
              { value: NEW_CLIENT, label: "+ New client…" },
            ]}
          />
        </FormField>

        {clientId === NEW_CLIENT && (
          <FormField id="project-new-client" label="New client’s name" error={errors.newClientName} hint="Added to the CRM; fill in contacts and GSTIN there">
            <Input
              id="project-new-client"
              value={newClientName}
              onChange={(e) => setNewClientName(e.target.value)}
              maxLength={150}
              placeholder="e.g. Acme Studio"
              autoFocus
            />
          </FormField>
        )}

        <FormField id="project-status" label="Status">
          <SelectField<ProjectStatus> id="project-status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        </FormField>

        <FormField id="project-progress" label={`Progress · ${status === "completed" ? 100 : progress}%`}>
          <input
            id="project-progress"
            type="range"
            min={0}
            max={100}
            step={5}
            value={status === "completed" ? 100 : progress}
            disabled={status === "completed"}
            onChange={(e) => setProgress(Number(e.target.value))}
            className="h-9 w-full accent-ink disabled:opacity-50"
          />
        </FormField>

        <FormField id="project-start" label="Start date" error={errors.startDate}>
          <Input id="project-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </FormField>

        <FormField id="project-due" label="Due date" error={errors.dueDate}>
          <Input id="project-due" type="date" min={startDate || undefined} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </FormField>

        <FormField id="project-lead" label="Project lead" error={errors.leadId}>
          <SelectField
            id="project-lead"
            value={leadId}
            onChange={(id) => {
              setLeadId(id);
              if (id !== NO_LEAD && !teamIds.includes(id)) setTeamIds((ids) => [...ids, id]);
            }}
            disabled={!members}
            options={[{ value: NO_LEAD, label: "No lead" }, ...(members ?? []).map((m) => ({ value: m.id, label: m.name }))]}
          />
        </FormField>

        <FormField id="project-accent" label="Colour">
          <div className="flex h-9 items-center gap-2">
            {ACCENTS.map((a) => (
              <button
                key={a}
                type="button"
                aria-label={a}
                aria-pressed={accent === a}
                onClick={() => setAccent(a)}
                className={cn(
                  "size-7 rounded-full ring-offset-2 transition",
                  ACCENT_STYLES[a].panel,
                  accent === a ? "ring-2 ring-ink" : "opacity-70 hover:opacity-100",
                )}
              />
            ))}
          </div>
        </FormField>

        {/* Team */}
        <div className="grid gap-1.5 sm:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-ink-muted">
              Team <span className="text-ink-subtle">· {teamIds.length} selected</span>
            </span>
            {departmentMembers.length > 0 && (
              <button
                type="button"
                className="text-xs font-medium text-ink underline-offset-2 hover:underline"
                onClick={() => setTeamIds((ids) => [...new Set([...ids, ...departmentMembers.map((m) => m.id)])])}
              >
                Add everyone in {department.trim()}
              </button>
            )}
          </div>
          <div className="rounded-lg border border-border">
            <div className="flex items-center gap-2 border-b border-border px-3">
              <Search className="size-3.5 text-ink-subtle" aria-hidden />
              <input
                value={memberQuery}
                onChange={(e) => setMemberQuery(e.target.value)}
                placeholder="Search people"
                aria-label="Search people"
                className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-ink-subtle"
              />
            </div>
            <div className="max-h-48 overflow-y-auto p-1">
              {!members ? (
                <p className="flex items-center gap-2 px-2 py-3 text-xs text-ink-muted">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden /> Loading people…
                </p>
              ) : shownMembers.length === 0 ? (
                <p className="px-2 py-3 text-xs text-ink-muted">No one matches.</p>
              ) : (
                shownMembers.map((m) => (
                  <label
                    key={m.id}
                    className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-surface"
                  >
                    <Checkbox checked={teamIds.includes(m.id)} onCheckedChange={() => toggleMember(m.id)} />
                    <UserAvatar name={m.name} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">{m.name}</span>
                    <span className="truncate text-xs text-ink-subtle">
                      {[m.designation, m.department].filter(Boolean).join(" · ")}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
          {errors.teamIds && <p className="text-xs text-red-600">{errors.teamIds}</p>}
        </div>

        <FormField id="project-description" label="Description" error={errors.description} className="sm:col-span-2">
          <Textarea
            id="project-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={5000}
            rows={3}
            placeholder="What the project delivers"
          />
        </FormField>
      </div>

      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {formError}
        </p>
      )}

      <DialogFooter className="gap-2 sm:justify-between">
        {project ? (
          confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-ink-muted">Delete this project? Its tasks are kept.</span>
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirmDelete(false)}>
                Keep
              </Button>
              <Button type="button" variant="destructive" size="sm" onClick={remove} disabled={!!pending}>
                {pending === "delete" && <Loader2 className="animate-spin" aria-hidden />} Delete
              </Button>
            </div>
          ) : (
            <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} disabled={!!pending}>
              <Trash2 /> Delete
            </Button>
          )
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={!!pending}>
            {pending === "save" && <Loader2 className="animate-spin" aria-hidden />}
            {project ? "Save changes" : "Create project"}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}
