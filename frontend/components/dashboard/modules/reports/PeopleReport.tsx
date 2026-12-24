import { Banknote, CalendarOff, Fingerprint, UsersRound } from "lucide-react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { fmtMonth } from "@/components/dashboard/modules/finance/financeFormat";
import { LEAVE_TYPE_LABEL } from "@/components/dashboard/modules/leaves/leaveOptions";
import type { PeopleReport as Data } from "@/types/reports";

import { MonthChart, Pair, RankedBars, ReportTable, StatRow, days, fmtNumber, inr, percent, plural } from "./reportParts";

export function PeopleReport({ data }: { data: Data }) {
  const { headcount: h, leave, attendance, payroll } = data;
  return (
    <div className="grid gap-6">
      <StatRow>
        {h && <StatCard label="People" value={fmtNumber(h.count)} icon={UsersRound} accent="purple" hint={`${h.joined} joined, ${h.left} left (${percent(h.turnover)} turnover)`} />}
        {attendance && (
          <StatCard label="Attendance" value={percent(attendance.rate)} icon={Fingerprint} accent="lime" hint={attendance.averageHours === null ? "Working days less leave" : `${fmtNumber(attendance.averageHours)} hours a day on average`} />
        )}
        {leave && <StatCard label="Leave taken" value={days(leave.days)} icon={CalendarOff} accent="blue" hint="Approved, working days only" />}
        {payroll && <StatCard label="Salaries (gross)" value={inr(payroll.gross)} icon={Banknote} accent="purple" hint={`${inr(payroll.net)} net on ${plural(payroll.slips, "slip")}`} />}
      </StatRow>
      <Pair>
        {h && (
          <>
            <SectionCard title="Joined and left" description="By joining date and last working day">
              <MonthChart rows={h.months} series={[{ key: "joined", label: "Joined" }, { key: "left", label: "Left" }]} empty="Nobody joined or left in this period." />
            </SectionCard>
            <SectionCard title="People by department" description="At the end of the period, or today if it's still running">
              <RankedBars rows={h.departments.map((d) => ({ key: d.key, label: d.label, value: d.count }))} format={fmtNumber} empty="Nobody was here in this period." />
            </SectionCard>
          </>
        )}
        {attendance && (
          <SectionCard title="Attendance by person" description="Lowest first. Working days leave out weekly offs and approved leave; public holidays count as working days.">
            <ReportTable
              rows={attendance.people}
              rowKey={(r) => r.id}
              empty={attendance.tracked ? "No attendance in this period." : "Nobody has checked in yet."}
              columns={[
                { label: "Name", cell: (r) => r.name },
                { label: "Days in", cell: (r) => r.present },
                { label: "Working days", cell: (r) => fmtNumber(r.expected) },
                { label: "Attendance", cell: (r) => percent(r.rate) },
                { label: "Hours a day", cell: (r) => (r.averageHours === null ? "—" : fmtNumber(r.averageHours)) },
              ]}
            />
          </SectionCard>
        )}
        {leave && (
          <SectionCard title="Leave" description="Approved days in the period">
            <RankedBars rows={leave.types.map((t) => ({ key: t.type, label: LEAVE_TYPE_LABEL[t.type], value: t.days }))} format={days} empty="No leave taken in this period." />
            {leave.people.length > 0 && (
              <div className="mt-5">
                <ReportTable rows={leave.people} rowKey={(r) => r.id} empty="" columns={[{ label: "Name", cell: (r) => r.name }, { label: "Days", cell: (r) => fmtNumber(r.days) }]} />
              </div>
            )}
          </SectionCard>
        )}
        {payroll && (
          <SectionCard title="Salaries" description={`From generated salary slips. Loss of pay: ${days(payroll.lopDays)}.`}>
            <ReportTable
              rows={payroll.months.filter((m) => m.slips).reverse()}
              rowKey={(r) => r.month}
              empty="No salary slips in this period."
              columns={[
                { label: "Month", cell: (r) => fmtMonth(r.month) },
                { label: "Slips", cell: (r) => r.slips },
                { label: "Gross", cell: (r) => inr(r.gross) },
                { label: "Net pay", cell: (r) => inr(r.net) },
              ]}
            />
          </SectionCard>
        )}
      </Pair>
    </div>
  );
}
