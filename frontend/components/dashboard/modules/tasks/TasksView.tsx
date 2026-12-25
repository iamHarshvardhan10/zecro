"use client";

import { CalendarClock, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { KanbanBoard } from "@/components/dashboard/common/KanbanBoard";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PRIORITY, TASK_STATUS } from "@/constants/dashboard/status";
import { useLinkParam } from "@/hooks/useLinkParam";
import { usePermission, useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import { localToday, longDate, shiftDate } from "@/lib/dates";
import type { TaskStatus } from "@/types/dashboard";
import type { DailyTask, PersonRef, TaskDay } from "@/types/tasks";

import { TaskCard, TaskRemark } from "./TaskCard";
import { TaskFormDialog } from "./TaskFormDialog";
import { TASK_COLUMNS } from "./taskOptions";
import { TeamTasksSheet } from "./TeamTasksSheet";

type View = "board" | "list";

type FormState = { open: boolean; task: DailyTask | null; assigneeId: string };

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

/** Replaces a task wherever it appears in the day (used for quick status changes). */
const replaceTask = (day: TaskDay, task: DailyTask): TaskDay => {
  const swap = (list: DailyTask[]) => list.map((t) => (t.id === task.id ? task : t));
  return {
    ...day,
    mine: swap(day.mine),
    unassigned: swap(day.unassigned),
    team: day.team.map((entry) => ({ ...entry, tasks: swap(entry.tasks) })),
  };
};

export function TasksView() {
  // ?date=YYYY-MM-DD opens a day (search results).
  const [date, , version] = useLinkParam("date");
  const canView = usePermission("tasks.view");
  if (!canView) {
    return <PageHeader title="Tasks" description="You don't have access to tasks. Ask an admin for the Tasks permission." />;
  }
  return <DailyTasks key={version} initialDate={date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : null} />;
}

function DailyTasks({ initialDate }: { initialDate: string | null }) {
  const { user } = useSession();
  const today = localToday();
  const [date, setDate] = useState(initialDate ?? today);
  const [day, setDay] = useState<TaskDay | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [view, setView] = useState<View>("board");
  const [members, setMembers] = useState<PersonRef[] | null>(null);
  const [form, setForm] = useState<FormState>({ open: false, task: null, assigneeId: user.id });
  const [toDelete, setToDelete] = useState<DailyTask | null>(null);

  const isToday = date === today;

  const load = useCallback(
    () =>
      api.taskDay(date, date === localToday()).then(
        (result) => {
          setDay(result);
          setLoadError(null);
        },
        (err) => setLoadError(errorMessage(err)),
      ),
    [date],
  );

  useEffect(() => {
    let cancelled = false;
    api.taskDay(date, date === localToday()).then(
      (result) => !cancelled && setDay(result),
      (err) => !cancelled && setLoadError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [date]);

  // Members for the "Assigned to" picker, loaded once.
  useEffect(() => {
    api.taskMembers().then(setMembers, () => setMembers([]));
  }, []);

  const goTo = (next: string) => {
    if (next === date) return;
    setDate(next);
    setDay(null);
    setLoadError(null);
    setActionError(null);
  };

  /** Status change from the board, the menu or the team panel: shown at once, then confirmed. */
  const move = async (task: DailyTask, status: TaskStatus) => {
    // Entries carried on to a later day are history and can't be changed from here.
    if (task.status === status || !task.canEdit) return;
    setActionError(null);
    setDay((d) => (d ? replaceTask(d, { ...task, status }) : d));
    try {
      const saved = await api.updateTask(task.id, { status });
      setDay((d) => (d ? replaceTask(d, saved) : d));
    } catch (err) {
      setDay((d) => (d ? replaceTask(d, task) : d));
      setActionError(errorMessage(err));
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await api.deleteTask(toDelete.id);
      await load();
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  const openNew = (assigneeId = user.id) => setForm({ open: true, task: null, assigneeId });
  const openEdit = (task: DailyTask) => setForm({ open: true, task, assigneeId: task.assignee?.id ?? user.id });

  const mine = day?.mine ?? [];
  const done = mine.filter((t) => t.status === "done").length;
  // Today: tasks brought in from earlier days. Earlier days: tasks that moved on from this day.
  const carried = mine.filter((t) => (isToday ? t.pendingDays > 0 && t.status !== "done" : !!t.carriedForwardTo)).length;

  const listColumns: Column<DailyTask>[] = [
    {
      id: "title",
      header: "Task",
      sortKey: "title",
      cell: (t) => (
        <div className="grid gap-0.5">
          <button
            type="button"
            disabled={!t.canEdit}
            className="text-left font-medium enabled:hover:underline"
            onClick={() => openEdit(t)}
          >
            {t.title}
          </button>
          <TaskRemark task={t} />
        </div>
      ),
    },
    { id: "status", header: "Status", sortKey: "status", cell: (t) => <StatusPill {...TASK_STATUS[t.status]} /> },
    { id: "priority", header: "Priority", sortKey: "priority", cell: (t) => <StatusPill {...PRIORITY[t.priority]} /> },
    {
      id: "by",
      header: "Assigned by",
      className: "hidden md:table-cell",
      cell: (t) => (t.createdBy && t.createdBy.id !== user.id ? t.createdBy.name : "You"),
    },
  ];

  return (
    <>
      <PageHeader
        title="My tasks"
        description={
          day
            ? `${longDate(date)} · ${mine.length} task${mine.length === 1 ? "" : "s"}, ${done} done. Drag cards between columns to update status.`
            : longDate(date)
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <TeamTasksSheet day={day} onMove={move} onEdit={openEdit} onAddFor={openNew} />
            <Button className="rounded-full" onClick={() => openNew()}>
              <Plus /> New task
            </Button>
          </div>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Previous day" onClick={() => goTo(shiftDate(date, -1))}>
            <ChevronLeft />
          </Button>
          <Input
            type="date"
            aria-label="Day"
            value={date}
            onChange={(e) => e.target.value && goTo(e.target.value)}
            className="h-8 w-40 text-sm"
          />
          <Button variant="ghost" size="icon-sm" aria-label="Next day" onClick={() => goTo(shiftDate(date, 1))}>
            <ChevronRight />
          </Button>
          {!isToday && (
            <Button variant="ghost" size="sm" onClick={() => goTo(today)}>
              Today
            </Button>
          )}
        </div>
        <FilterTabs<View>
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: "Board" },
            { value: "list", label: "List" },
          ]}
        />
      </div>

      {actionError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {actionError}
        </p>
      )}

      {loadError ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {loadError}
        </p>
      ) : !day ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13.5rem),1fr))] gap-3">
          {TASK_COLUMNS.map((c) => (
            <Skeleton key={c.id} className="h-48 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          {carried > 0 && (
            <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
              <CalendarClock className="size-4 shrink-0" aria-hidden />
              {isToday
                ? `${carried} unfinished task${carried === 1 ? " was" : "s were"} carried over from earlier days. Each shows how long it has been pending.`
                : `${carried} task${carried === 1 ? " wasn't" : "s weren't"} finished on this day and moved on to the next day.`}
            </p>
          )}

          {mine.length === 0 && (
            <p className="rounded-xl bg-surface px-4 py-3 text-sm text-ink-muted">
              Nothing planned for you on this day.{" "}
              <button type="button" className="font-medium text-ink underline-offset-2 hover:underline" onClick={() => openNew()}>
                Add a task
              </button>
            </p>
          )}

          {view === "board" ? (
            <KanbanBoard
              layout="wrap"
              columns={TASK_COLUMNS}
              items={mine}
              getItemId={(task) => task.id}
              getColumnId={(task) => task.status}
              onMove={(id, status) => {
                const task = mine.find((t) => t.id === id);
                if (task) move(task, status);
              }}
              renderCard={(task) => (
                <TaskCard
                  task={task}
                  onMove={(status) => move(task, status)}
                  onEdit={() => openEdit(task)}
                  onDelete={() => setToDelete(task)}
                />
              )}
            />
          ) : (
            <DataTable
              data={mine}
              columns={listColumns}
              getRowId={(task) => task.id}
              searchKeys={["title"]}
              searchPlaceholder="Search my tasks…"
              initialSort={{ key: "status", direction: "asc" }}
            />
          )}
        </>
      )}

      <TaskFormDialog
        open={form.open}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        task={form.task}
        defaults={{ date, assigneeId: form.assigneeId }}
        members={members}
        canAssign={day?.canManage ?? false}
        currentUserId={user.id}
        onSaved={() => load()}
      />

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this task?"
        description={<>&ldquo;{toDelete?.title}&rdquo; will be removed for everyone.</>}
        confirmLabel="Delete task"
        onConfirm={remove}
      />
    </>
  );
}
