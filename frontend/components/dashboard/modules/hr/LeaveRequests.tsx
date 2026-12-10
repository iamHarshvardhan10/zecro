"use client";

import { Check, X } from "lucide-react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { LEAVE_STATUS } from "@/constants/dashboard/status";
import { formatDate } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { reviewLeave, selectLeaveRequests } from "@/redux/slices/hrSlice";

export function LeaveRequests() {
  const dispatch = useAppDispatch();
  // Pending requests first, then most recent.
  const requests = [...useAppSelector(selectLeaveRequests)].sort(
    (a, b) => Number(b.status === "pending") - Number(a.status === "pending") || b.from.localeCompare(a.from),
  );

  return (
    <SectionCard title="Leave requests" description="Approve or decline time off">
      <ul className="divide-y divide-border">
        {requests.map((request) => (
          <li key={request.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
            <UserAvatar name={request.employee} />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-ink">{request.employee}</p>
              <p className="text-xs text-ink-muted capitalize">
                {request.type} · {request.days} day{request.days > 1 ? "s" : ""} · {formatDate(request.from)} → {formatDate(request.to)}
              </p>
            </div>
            {request.status === "pending" ? (
              <div className="flex gap-1">
                <Button size="sm" variant="outline" onClick={() => dispatch(reviewLeave({ id: request.id, status: "approved" }))}>
                  <Check /> Approve
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label={`Decline leave for ${request.employee}`} onClick={() => dispatch(reviewLeave({ id: request.id, status: "rejected" }))}>
                  <X />
                </Button>
              </div>
            ) : (
              <StatusPill {...LEAVE_STATUS[request.status]} />
            )}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
