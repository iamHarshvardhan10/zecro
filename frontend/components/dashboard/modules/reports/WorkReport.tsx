import { CircleCheck, FolderKanban, Hourglass, Timer } from "lucide-react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { fmtDate } from "@/components/dashboard/modules/finance/financeFormat";
import { PROJECT_STATUS } from "@/constants/dashboard/status";
import type { WorkReport as Data } from "@/types/reports";

import { MonthChart, Pair, ReportTable, StatRow, fmtNumber, percent, plural, trend } from "./reportParts";

export function WorkReport({ data, compared }: { data: Data; compared: string }) {
  const { projects, tasks } = data;
  return (
    <div className="grid gap-6">
      <StatRow>
        {tasks && (
          <>
            <StatCard label="Tasks finished" value={fmtNumber(tasks.done)} icon={CircleCheck} accent="lime" change={trend(tasks.change)} hint={tasks.change == null ? undefined : compared} />
            <StatCard label="Finished on the planned day" value={percent(tasks.onTimeRate)} icon={Timer} accent="purple" hint="Not carried over to a later day" />
            <StatCard label="Open tasks today" value={fmtNumber(tasks.openNow)} icon={Hourglass} accent="blue" hint={`${fmtNumber(tasks.lateNow)} carried over`} />
          </>
        )}
        {projects && <StatCard label="Active projects" value={fmtNumber(projects.active)} icon={FolderKanban} accent="purple" hint={projects.late ? `${plural(projects.late, "project")} past the due date` : "None past the due date"} />}
      </StatRow>
      {tasks && (
        <Pair>
          <SectionCard title="Tasks finished" description="By month">
            <MonthChart rows={tasks.months} series={[{ key: "done", label: "Finished" }]} empty="No tasks finished in this period." />
          </SectionCard>
          <SectionCard title="By person" description="Open and carried over are as of today">
            <ReportTable
              rows={tasks.people}
              rowKey={(r) => r.key}
              empty="No tasks yet."
              columns={[
                { label: "Name", cell: (r) => r.label },
                { label: "Finished", cell: (r) => r.done },
                { label: "On the planned day", cell: (r) => percent(r.onTimeRate) },
                { label: "Open", cell: (r) => r.open },
                { label: "Carried over", cell: (r) => r.late },
              ]}
            />
          </SectionCard>
        </Pair>
      )}
      {projects && (
        <SectionCard title="Projects" description="Late ones first, then by due date">
          <ReportTable
            rows={projects.list}
            rowKey={(r) => r.id}
            empty="No projects yet."
            columns={[
              { label: "Project", cell: (r) => r.name },
              { label: "Client", left: true, cell: (r) => r.client ?? "Internal" },
              { label: "Lead", left: true, cell: (r) => r.lead ?? "—" },
              { label: "Status", left: true, cell: (r) => <StatusPill {...PROJECT_STATUS[r.status]} /> },
              { label: "Progress", cell: (r) => `${r.progress}%` },
              { label: "Tasks finished", cell: (r) => r.done },
              { label: "Open tasks", cell: (r) => r.open },
              { label: "Due", cell: (r) => <span className={r.late ? "text-red-600" : undefined}>{fmtDate(r.dueDate)}{r.late && " (late)"}</span> },
            ]}
          />
        </SectionCard>
      )}
    </div>
  );
}
