"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApiData } from "@/hooks/useApiData";
import { adminApi } from "@/lib/adminApi";

import { LoadState, SubscriptionPill, fmtAgo, fmtBytes, fmtDate } from "./adminFormat";

export function OrganizationView() {
  const { id } = useParams<{ id: string }>();
  // A new id is a new page: start again rather than show the last organization meanwhile.
  return <Organization key={id} id={id} />;
}

function Organization({ id }: { id: string }) {
  const { data: o, error } = useApiData(() => adminApi.organization(id));
  if (!o) return <LoadState error={error} />;
  const stored = o.storage.reduce((sum, s) => sum + s.bytes, 0);
  const facts = [
    ["Owner", o.owner ? `${o.owner.name} (${o.owner.email})` : "No owner"],
    ["Plan", o.plan.name],
    ["Members", o.plan.maxMembers === null ? `${o.members}` : `${o.members} of ${o.plan.maxMembers}`],
    ["Last login", fmtAgo(o.lastLoginAt)],
    ["Joined", fmtDate(o.createdAt)],
    ["Industry", o.industry ?? "Not given"],
    ["Country", o.country ?? "Not given"],
  ];

  return (
    <>
      <Link href="/admin/organizations" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Organizations
      </Link>
      <PageHeader title={o.name} actions={<SubscriptionPill org={o} />} />

      <SectionCard title="Account">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-ink-subtle">{label}</dt>
              <dd className="text-sm break-words text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <SectionCard title="What they use" description="How many of each; the contents stay private to them">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Module</TableHead>
                <TableHead className="text-right">Last 30 days</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {o.modules.map((m) => (
                <TableRow key={m.label} className={m.total ? undefined : "text-ink-subtle"}>
                  <TableCell>{m.label}</TableCell>
                  <TableCell className="text-right">{m.recent.toLocaleString("en-IN")}</TableCell>
                  <TableCell className="text-right">{m.total.toLocaleString("en-IN")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </SectionCard>

        <SectionCard title="File storage" description={`${fmtBytes(stored)} in all`}>
          <ul className="grid gap-3 text-sm">
            {o.storage.map((s) => (
              <li key={s.label} className="flex justify-between">
                <span className="text-ink">{s.label}</span>
                <span className="text-ink-muted">{fmtBytes(s.bytes)}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>

      <SectionCard title="Members">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Last login</TableHead>
              <TableHead>Joined</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {o.memberList.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <span className="text-ink">{m.name}</span> {!m.isActive && <StatusPill label="Deactivated" tone="neutral" />}
                  <p className="text-xs text-ink-muted">{m.email}</p>
                </TableCell>
                <TableCell>{m.role}</TableCell>
                <TableCell>{fmtAgo(m.lastLoginAt)}</TableCell>
                <TableCell>{fmtDate(m.createdAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SectionCard>
    </>
  );
}
