"use client";

import { Check, Loader2, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { LeaveRequest } from "@/types/leaves";

import { LEAVE_STATUS_META, LEAVE_TYPE_LABEL, describeLeaveDates, formatDays } from "./leaveOptions";

type LeaveRequestListProps = {
  requests: LeaveRequest[];
  /** Show who asked (the team view). */
  showMember?: boolean;
  emptyText: string;
  /** Called with the updated request after a cancel or review. */
  onChanged: (request: LeaveRequest) => void;
  onError: (message: string) => void;
};

export function LeaveRequestList({ requests, showMember, emptyText, onChanged, onError }: LeaveRequestListProps) {
  const [toCancel, setToCancel] = useState<LeaveRequest | null>(null);
  const [toReview, setToReview] = useState<{ request: LeaveRequest; decision: "approved" | "rejected" } | null>(null);

  if (!requests.length) return <p className="py-8 text-center text-sm text-ink-subtle">{emptyText}</p>;

  const cancel = async () => {
    if (!toCancel) return;
    try {
      onChanged(await api.cancelLeave(toCancel.id));
    } catch (err) {
      onError(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  return (
    <>
      <ul className="divide-y divide-border">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start gap-3 py-4 first:pt-0 last:pb-0">
            {showMember && <UserAvatar name={r.user.name} />}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {showMember && <span className="text-sm font-medium text-ink">{r.user.name}</span>}
                <span className="text-sm text-ink">{describeLeaveDates(r)}</span>
                <StatusPill {...LEAVE_STATUS_META[r.status]} />
              </div>
              <p className="text-xs text-ink-muted">
                {LEAVE_TYPE_LABEL[r.type]} · {r.duration === "half_day" ? "Half day" : formatDays(r.days)}
              </p>
              <p className="text-sm whitespace-pre-wrap wrap-break-word text-ink-muted">{r.reason}</p>
              {r.reviewedBy && (r.status === "approved" || r.status === "rejected") && (
                <p className="text-xs text-ink-subtle">
                  {r.status === "approved" ? "Approved" : "Rejected"} by {r.reviewedBy.name}
                  {r.reviewNote && <> · &ldquo;{r.reviewNote}&rdquo;</>}
                </p>
              )}
            </div>
            <div className="flex shrink-0 gap-1">
              {r.canReview && (
                <>
                  <Button size="sm" variant="outline" onClick={() => setToReview({ request: r, decision: "approved" })}>
                    <Check /> Approve
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setToReview({ request: r, decision: "rejected" })}>
                    <X /> Reject
                  </Button>
                </>
              )}
              {r.canCancel && !r.canReview && (
                <Button size="sm" variant="ghost" onClick={() => setToCancel(r)}>
                  Cancel
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={!!toCancel}
        onOpenChange={(open) => !open && setToCancel(null)}
        title="Cancel this leave?"
        description={
          toCancel && (
            <>
              {describeLeaveDates(toCancel)} ({formatDays(toCancel.days)})
              {toCancel.status === "approved" ? " was already approved. Its days go back to the balance." : " will be withdrawn."}
            </>
          )
        }
        confirmLabel="Cancel leave"
        onConfirm={cancel}
      />

      <ReviewDialog
        review={toReview}
        onClose={() => setToReview(null)}
        onReviewed={onChanged}
      />
    </>
  );
}

function ReviewDialog({
  review,
  onClose,
  onReviewed,
}: {
  review: { request: LeaveRequest; decision: "approved" | "rejected" } | null;
  onClose: () => void;
  onReviewed: (request: LeaveRequest) => void;
}) {
  return (
    <Dialog open={!!review} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{review && <ReviewForm {...review} onClose={onClose} onReviewed={onReviewed} />}</DialogContent>
    </Dialog>
  );
}

function ReviewForm({
  request,
  decision,
  onClose,
  onReviewed,
}: {
  request: LeaveRequest;
  decision: "approved" | "rejected";
  onClose: () => void;
  onReviewed: (request: LeaveRequest) => void;
}) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const approve = decision === "approved";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      onReviewed(await api.reviewLeave(request.id, decision, note.trim() || null));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{approve ? "Approve" : "Reject"} leave for {request.user.name}?</DialogTitle>
        <DialogDescription>
          {describeLeaveDates(request)} · {formatDays(request.days)}.{" "}
          {approve ? "The days come off their leave for the year." : "Their days are released."} They&apos;ll get an email.
        </DialogDescription>
      </DialogHeader>
      <Textarea
        aria-label="Note to the employee"
        placeholder={approve ? "Note (optional), e.g. Enjoy your break!" : "Note (optional), e.g. We have a release that week."}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={1000}
        rows={3}
      />
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Back
        </Button>
        <Button type="submit" variant={approve ? "default" : "destructive"} disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />} {approve ? "Approve" : "Reject"}
        </Button>
      </DialogFooter>
    </form>
  );
}
