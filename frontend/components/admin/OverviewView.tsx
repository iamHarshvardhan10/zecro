"use client";

import { AlertTriangle, Building2, Clock, Hourglass, MoonStar, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { MeterBar } from "@/components/dashboard/common/MeterBar";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { useApiData } from "@/hooks/useApiData";
import { adminApi } from "@/lib/adminApi";

import { LoadState, fmtDate, plural } from "./adminFormat";

const num = (n: number) => n.toLocaleString("en-IN");

export function OverviewView() {
  const { data, error } = useApiData(adminApi.overview);
  if (!data) return <LoadState error={error} />;
  const { organizations: o, members, plans, signups } = data;
  const mostSignups = Math.max(1, ...signups.map((w) => w.count));

  return (
    <>
      <PageHeader title="Overview" description="Every organization on the platform" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CardLink href="/admin/organizations">
          <StatCard label="Organizations" value={num(o.total)} icon={Building2} hint={`${num(o.newWeek)} new this week, ${num(o.newMonth)} in 30 days`} />
        </CardLink>
        <StatCard label="Active members" value={num(members.active)} icon={Users} accent="blue" hint={`Logged in within 30 days, of ${num(members.total)}`} />
        <CardLink href="/admin/health">
          <StatCard label="Kinds of errors today" value={num(data.errorsToday)} icon={AlertTriangle} accent="lime" hint="In the last 24 hours" />
        </CardLink>
        <CardLink href="/admin/organizations?view=trial_ending">
          <StatCard label="Trials ending" value={num(o.trialEnding)} icon={Hourglass} accent="blue" hint="Within 7 days" />
        </CardLink>
        <CardLink href="/admin/organizations?view=trial_ended">
          <StatCard label="Trials ended" value={num(o.trialEnded)} icon={Clock} accent="lime" hint="Still have full access" />
        </CardLink>
        <CardLink href="/admin/organizations?view=quiet">
          <StatCard label="Gone quiet" value={num(o.quiet)} icon={MoonStar} hint="No login for 14 days" />
        </CardLink>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="New organizations" description="Each of the last 12 weeks">
          <ol className="flex h-36 items-end gap-1.5">
            {signups.map((w) => {
              const label = `Week from ${fmtDate(w.from)}: ${plural(w.count, "organization")}`;
              return (
                <li key={w.from} title={label} className="flex h-full flex-1 flex-col justify-end gap-1 text-center text-[10px] text-ink-muted">
                  <span className="sr-only">{label}</span>
                  <span aria-hidden>{w.count || ""}</span>
                  <span
                    aria-hidden
                    className="rounded-t bg-brand-purple"
                    style={{ height: w.count ? `${(w.count / mostSignups) * 80}%` : "2px", opacity: w.count ? 1 : 0.3 }}
                  />
                </li>
              );
            })}
          </ol>
          <p className="mt-2 flex justify-between text-xs text-ink-subtle">
            <span>{fmtDate(signups[0].from)}</span>
            <span>Now</span>
          </p>
        </SectionCard>

        <SectionCard title="Plans" description="Organizations on each plan">
          <ul className="grid gap-4">
            {plans.map((p) => (
              <li key={p.id} className="grid gap-1.5">
                <p className="flex justify-between text-sm">
                  <span className="text-ink">{p.name}</span>
                  <span className="text-ink-muted">{num(p.count)}</span>
                </p>
                <MeterBar value={o.total ? (p.count / o.total) * 100 : 0} label={`${p.name}: ${plural(p.count, "organization")}`} />
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </>
  );
}

function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="rounded-2xl outline-none transition-opacity hover:opacity-80 focus-visible:ring-3 focus-visible:ring-ring/50">
      {children}
    </Link>
  );
}
