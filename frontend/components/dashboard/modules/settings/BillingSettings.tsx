"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { FormError } from "@/components/auth/AuthShell";
import { PlanCard } from "@/components/common/PlanCard";
import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { MeterBar } from "@/components/dashboard/common/MeterBar";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { useApiData } from "@/hooks/useApiData";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import { formatPlanPrice, formatTimestamp } from "@/lib/format";
import { useAppDispatch } from "@/redux/hooks";
import { organizationUpdated } from "@/redux/slices/authSlice";
import type { Plan, SubscriptionStatus } from "@/types/auth";

const STATUS: Record<SubscriptionStatus, { label: string; tone: "success" | "info" | "warning" | "danger" }> = {
  active: { label: "Active", tone: "success" },
  trialing: { label: "Free trial", tone: "info" },
  past_due: { label: "Payment due", tone: "warning" },
  canceled: { label: "Canceled", tone: "danger" },
};

export function BillingSettings() {
  const canManage = usePermission("billing.manage");
  const dispatch = useAppDispatch();
  const org = useApiData(api.organization);
  const plans = useApiData(api.plans);
  const [target, setTarget] = useState<Plan | null>(null);

  if (org.error || plans.error) return <FormError message={org.error ?? plans.error} />;
  if (!org.data || !plans.data) {
    return <Loader2 className="mx-auto my-10 size-5 animate-spin text-ink-muted" aria-label="Loading billing" />;
  }

  const { plan, usage, subscriptionStatus, currentPeriodEnd } = org.data;
  const status = STATUS[subscriptionStatus];
  const seatPct = usage.maxMembers ? (usage.used / usage.maxMembers) * 100 : 0;
  const isDowngrade = (p: Plan) => p.priceMonthly < plan.priceMonthly;

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          title="Current plan"
          description={
            subscriptionStatus === "trialing" && currentPeriodEnd
              ? `Free trial until ${formatTimestamp(currentPeriodEnd)}`
              : "Your organization's subscription"
          }
          action={<StatusPill label={status.label} tone={status.tone} />}
        >
          <div className="rounded-xl bg-gradient-to-br from-brand-lime-soft to-brand-lime p-5">
            <p className="text-sm text-ink/70">{plan.name} plan</p>
            <p className="text-3xl font-medium text-ink">
              {formatPlanPrice(plan.priceMonthly, plan.currency)}
              {plan.priceMonthly > 0 && <span className="text-sm font-normal text-ink/70">/month</span>}
            </p>
            {plan.description && <p className="mt-2 text-sm text-ink/80">{plan.description}</p>}
          </div>
        </SectionCard>

        <SectionCard title="Usage" description="Seats include pending invitations">
          <div className="space-y-1.5">
            <div className="flex justify-between text-sm">
              <span className="text-ink">Seats</span>
              <span className="text-xs text-ink-muted">
                {usage.used} / {usage.maxMembers ?? "Unlimited"}
              </span>
            </div>
            {usage.maxMembers != null && (
              <MeterBar value={seatPct} accent={seatPct >= 100 ? "danger" : seatPct >= 80 ? "purple" : "blue"} label="Seats used" />
            )}
            <p className="pt-1 text-xs text-ink-muted">
              {usage.members} active {usage.members === 1 ? "member" : "members"} · {usage.pendingInvites} pending{" "}
              {usage.pendingInvites === 1 ? "invitation" : "invitations"}
            </p>
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Plans"
        description={canManage ? "Paid plans start with a free trial" : "Only the organization owner can change the plan"}
      >
        <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Subscription plans">
          {plans.data.map((p, index) => (
            <PlanCard
              key={p.code}
              index={index}
              plan={p}
              selected={p.code === plan.code}
              badge={p.code === plan.code ? "Current" : undefined}
              disabled={!canManage}
              onSelect={() => p.code !== plan.code && setTarget(p)}
            />
          ))}
        </div>
      </SectionCard>

      {target && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setTarget(null)}
          title={`Switch to ${target.name}?`}
          description={
            isDowngrade(target)
              ? `Your organization will move to the ${target.name} plan${target.maxMembers != null ? `, which allows up to ${target.maxMembers} members` : ""}.`
              : `Your organization will move to the ${target.name} plan (${formatPlanPrice(target.priceMonthly, target.currency)}/month), starting with a free trial.`
          }
          confirmLabel={`Switch to ${target.name}`}
          onConfirm={async () => {
            const updated = await api.changePlan(target.code);
            org.setData(updated);
            dispatch(organizationUpdated(updated));
          }}
        />
      )}
    </div>
  );
}
