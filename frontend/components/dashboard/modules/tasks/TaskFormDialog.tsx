"use client";

import { Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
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
import { ApiError, api } from "@/lib/api";
import type { Priority, TaskStatus } from "@/types/dashboard";
import type { DailyTask, PersonRef, TaskInput } from "@/types/tasks";

import { PRIORITY_OPTIONS, STATUS_OPTIONS } from "./taskOptions";

type TaskFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Task to edit; leave out to create one. */
  task?: DailyTask | null;
  /** Starting values for a new task. */
  defaults: { date: string; assigneeId: string };
  members: PersonRef[] | null;
  /** May assign the task to anyone (tasks.manage); otherwise it's for the current user. */
  canAssign: boolean;
  currentUserId: string;
  onSaved: (task: DailyTask) => void;
};

const fromTask = (task: DailyTask): TaskInput => ({
  title: task.title,
  description: task.description,
  date: task.date,
  assigneeId: task.assignee?.id ?? "",
  status: task.status,
  priority: task.priority,
  tags: task.tags,
});

/** Create or edit a task. Mounted fresh each time it opens, so the form starts from its props. */
export function TaskFormDialog(props: TaskFormDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-lg">{props.open && <TaskForm {...props} />}</DialogContent>
    </Dialog>
  );
}

function TaskForm({ onOpenChange, task, defaults, members, canAssign, currentUserId, onSaved }: TaskFormDialogProps) {
  const [values, setValues] = useState<TaskInput>(() =>
    task
      ? fromTask(task)
      : { title: "", description: null, date: defaults.date, assigneeId: defaults.assigneeId, status: "todo", priority: "medium", tags: [] },
  );
  const [tagText, setTagText] = useState(values.tags.join(", "));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const update = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) => setValues((prev) => ({ ...prev, [key]: value }));

  const people = members ?? [];
  const assigneeOptions = people.length
    ? people.map((m) => ({ value: m.id, label: m.id === currentUserId ? `${m.name} (you)` : m.name }))
    : task?.assignee
      ? [{ value: task.assignee.id, label: task.assignee.name }]
      : [];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!values.title.trim()) {
      setErrors({ title: "Give the task a title" });
      return;
    }
    const data: TaskInput = {
      ...values,
      title: values.title.trim(),
      description: values.description?.trim() || null,
      tags: [...new Set(tagText.split(",").map((t) => t.trim()).filter(Boolean))],
    };
    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      onSaved(task ? await api.updateTask(task.id, data) : await api.createTask(data));
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{task ? "Edit task" : "New task"}</DialogTitle>
        <DialogDescription>
          {task ? "Changes are saved for everyone on the team." : "The task shows on the assignee's board for the chosen day."}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="task-title" label="Title" error={errors.title} className="sm:col-span-2">
          <Input
            id="task-title"
            value={values.title}
            onChange={(e) => update("title", e.target.value)}
            maxLength={200}
            aria-invalid={!!errors.title}
            autoFocus
          />
        </FormField>
        <FormField id="task-description" label="Description (optional)" error={errors.description} className="sm:col-span-2">
          <Textarea
            id="task-description"
            value={values.description ?? ""}
            onChange={(e) => update("description", e.target.value)}
            maxLength={5000}
            rows={3}
          />
        </FormField>
        <FormField id="task-date" label="Day" error={errors.date}>
          <Input id="task-date" type="date" value={values.date} onChange={(e) => e.target.value && update("date", e.target.value)} />
        </FormField>
        <FormField
          id="task-assignee"
          label="Assigned to"
          error={errors.assigneeId}
          hint={canAssign ? undefined : "You can add tasks for yourself"}
        >
          <SelectField
            id="task-assignee"
            value={values.assigneeId}
            onChange={(v) => update("assigneeId", v)}
            disabled={!canAssign || !members}
            options={assigneeOptions}
          />
        </FormField>
        <FormField id="task-status" label="Status">
          <SelectField<TaskStatus> id="task-status" value={values.status} onChange={(v) => update("status", v)} options={STATUS_OPTIONS} />
        </FormField>
        <FormField id="task-priority" label="Priority">
          <SelectField<Priority>
            id="task-priority"
            value={values.priority}
            onChange={(v) => update("priority", v)}
            options={PRIORITY_OPTIONS}
          />
        </FormField>
        <FormField id="task-tags" label="Tags (optional)" hint="Separate with commas" error={errors.tags} className="sm:col-span-2">
          <Input id="task-tags" value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="design, client" />
        </FormField>
      </div>

      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {formError}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />} {task ? "Save changes" : "Create task"}
        </Button>
      </DialogFooter>
    </form>
  );
}
