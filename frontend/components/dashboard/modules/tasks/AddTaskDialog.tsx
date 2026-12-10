"use client";

import { Plus } from "lucide-react";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PRIORITY, TASK_STATUS } from "@/constants/dashboard/status";
import { PROJECTS } from "@/data/mock/work";
import { useDisclosure } from "@/hooks/useDisclosure";
import { useAppDispatch } from "@/redux/hooks";
import { addTask, type NewTaskInput } from "@/redux/slices/tasksSlice";
import type { Priority, TaskStatus } from "@/types/dashboard";

import { ASSIGNEES } from "./taskOptions";

const EMPTY_TASK: NewTaskInput = {
  title: "",
  project: PROJECTS[0].name,
  assignee: ASSIGNEES[0],
  status: "todo",
  priority: "medium",
  dueDate: "",
  tags: [],
};

export function AddTaskDialog() {
  const dispatch = useAppDispatch();
  const { isOpen, setIsOpen, close } = useDisclosure();
  const [values, setValues] = useState<NewTaskInput>(EMPTY_TASK);
  const [error, setError] = useState<string>();

  const update = <K extends keyof NewTaskInput>(key: K, value: NewTaskInput[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!values.title.trim()) {
      setError("Give the task a title");
      return;
    }
    dispatch(
      addTask({
        ...values,
        dueDate: values.dueDate || new Date().toISOString().slice(0, 10),
      }),
    );
    setValues(EMPTY_TASK);
    setError(undefined);
    close();
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger render={<Button className="rounded-full" />}>
        <Plus /> New task
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit} noValidate className="grid gap-5">
          <DialogHeader>
            <DialogTitle>New task</DialogTitle>
            <DialogDescription>Tasks appear on the board in the column you choose.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="task-title" label="Title" error={error} className="sm:col-span-2">
              <Input id="task-title" value={values.title} onChange={(e) => update("title", e.target.value)} aria-invalid={!!error} />
            </FormField>
            <FormField id="task-project" label="Project">
              <SelectField id="task-project" value={values.project} onChange={(v) => update("project", v)} options={PROJECTS.map((p) => ({ value: p.name, label: p.name }))} />
            </FormField>
            <FormField id="task-assignee" label="Assignee">
              <SelectField id="task-assignee" value={values.assignee} onChange={(v) => update("assignee", v)} options={ASSIGNEES.map((a) => ({ value: a, label: a }))} />
            </FormField>
            <FormField id="task-status" label="Status">
              <SelectField<TaskStatus>
                id="task-status"
                value={values.status}
                onChange={(v) => update("status", v)}
                options={(Object.keys(TASK_STATUS) as TaskStatus[]).map((s) => ({ value: s, label: TASK_STATUS[s].label }))}
              />
            </FormField>
            <FormField id="task-priority" label="Priority">
              <SelectField<Priority>
                id="task-priority"
                value={values.priority}
                onChange={(v) => update("priority", v)}
                options={(Object.keys(PRIORITY) as Priority[]).map((p) => ({ value: p, label: PRIORITY[p].label }))}
              />
            </FormField>
            <FormField id="task-due" label="Due date" className="sm:col-span-2">
              <Input id="task-due" type="date" value={values.dueDate} onChange={(e) => update("dueDate", e.target.value)} />
            </FormField>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Create task</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
