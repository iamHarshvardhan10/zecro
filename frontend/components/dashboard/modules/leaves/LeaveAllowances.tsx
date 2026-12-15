"use client";

import { Check, Loader2, Search } from "lucide-react";
import { useState, type FormEvent } from "react";

import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { LeaveBalance, MemberAllowance } from "@/types/leaves";

type LeaveAllowancesProps = {
  year: number;
  members: MemberAllowance[];
  /** May change allowances (hr.manage). */
  canEdit: boolean;
  onSaved: (userId: string, balance: LeaveBalance) => void;
};

/** Every member's leave for the year; HR sets each one's total. */
export function LeaveAllowances({ year, members, canEdit, onSaved }: LeaveAllowancesProps) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const visible = q
    ? members.filter((m) => m.member.name.toLowerCase().includes(q) || m.member.designation?.toLowerCase().includes(q))
    : members;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-muted">
          {canEdit
            ? `Set how many days of leave each member gets in ${year}. Members without an allowance can't apply.`
            : `Leave for ${year}. Only HR can change allowances.`}
        </p>
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-subtle" aria-hidden />
          <Input
            aria-label="Search members"
            placeholder="Search members"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-ink-muted">
              <th className="py-2 pr-3 font-medium">Member</th>
              <th className="px-3 py-2 font-medium">Allowance</th>
              <th className="px-3 py-2 text-right font-medium">Used</th>
              <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Pending</th>
              <th className="py-2 pl-3 text-right font-medium">Left</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visible.map(({ member, balance }) => (
              <tr key={member.id}>
                <td className="py-3 pr-3">
                  <div className="flex items-center gap-3">
                    <UserAvatar name={member.name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{member.name}</p>
                      <p className="truncate text-xs text-ink-subtle">{member.designation ?? member.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3">
                  {canEdit ? (
                    <AllowanceInput key={`${year}-${balance.total}`} userId={member.id} year={year} balance={balance} onSaved={onSaved} />
                  ) : balance.isSet ? (
                    `${balance.total} days`
                  ) : (
                    <span className="text-ink-subtle">Not set</span>
                  )}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{balance.approved}</td>
                <td className="hidden px-3 py-3 text-right tabular-nums sm:table-cell">{balance.pending}</td>
                <td
                  className={cn(
                    "py-3 pl-3 text-right font-medium tabular-nums",
                    !balance.isSet ? "text-ink-subtle" : balance.available <= 0 ? "text-red-600" : "text-ink",
                  )}
                >
                  {balance.isSet ? balance.available : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && <p className="py-8 text-center text-sm text-ink-subtle">No members match your search.</p>}
      </div>
    </div>
  );
}

function AllowanceInput({
  userId,
  year,
  balance,
  onSaved,
}: {
  userId: string;
  year: number;
  balance: LeaveBalance;
  onSaved: LeaveAllowancesProps["onSaved"];
}) {
  const initial = balance.isSet ? String(balance.total) : "";
  const [value, setValue] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = value.trim() !== initial && value.trim() !== "";

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!changed) return;
    setPending(true);
    setError(null);
    try {
      onSaved(userId, await api.setLeaveAllowance(userId, year, Number(value)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save");
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={save} className="grid gap-1">
      <div className="flex items-center gap-1">
        <Input
          type="number"
          inputMode="decimal"
          min={0}
          max={365}
          step={0.5}
          aria-label="Leave days for the year"
          placeholder="Not set"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-8 w-20 text-sm"
        />
        <span className="text-xs text-ink-subtle">days</span>
        {changed && (
          <Button type="submit" size="icon-xs" variant="outline" aria-label="Save allowance" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Check />}
          </Button>
        )}
      </div>
      {error && <p className="max-w-56 text-xs text-red-600">{error}</p>}
    </form>
  );
}
