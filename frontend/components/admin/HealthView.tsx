"use client";

import { CircleCheck } from "lucide-react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApiData } from "@/hooks/useApiData";
import { adminApi } from "@/lib/adminApi";

import { LoadState, fmtDateTime } from "./adminFormat";

const KIND = { server: "Server", job: "Background job", email: "Email" };

export function HealthView() {
  const { data, error, reload } = useApiData(adminApi.health);
  if (!data) return <LoadState error={error} />;

  return (
    <>
      <PageHeader
        title="System health"
        actions={
          <Button variant="outline" size="sm" onClick={reload}>
            Refresh
          </Button>
        }
      />
      <SectionCard title="Services" description="On the server that answered">
        <ul className="grid gap-4 sm:grid-cols-2">
          {data.services.map((s) => (
            <li key={s.label} className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-ink">{s.label}</p>
                <p className="text-xs text-ink-muted">{s.detail}</p>
              </div>
              <StatusPill label={s.ok ? "OK" : "Check"} tone={s.ok ? "success" : "warning"} />
            </li>
          ))}
        </ul>
      </SectionCard>

      <SectionCard title="Errors" description="The last 30 days, newest first. The full message is in the server console.">
        {data.errors.length === 0 ? (
          <EmptyState title="No errors" icon={CircleCheck} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Where</TableHead>
                <TableHead>Error</TableHead>
                <TableHead className="text-right">Times</TableHead>
                <TableHead>Last seen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.errors.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>
                    <span className="text-ink">{e.source}</span>
                    <p className="text-xs text-ink-muted">{KIND[e.kind]}</p>
                  </TableCell>
                  <TableCell>
                    {e.error}
                    {e.location && <p className="font-mono text-xs text-ink-muted">{e.location}</p>}
                  </TableCell>
                  <TableCell className="text-right">{e.count.toLocaleString("en-IN")}</TableCell>
                  <TableCell>
                    {fmtDateTime(e.lastSeenAt)}
                    <p className="text-xs text-ink-muted">First {fmtDateTime(e.firstSeenAt)}</p>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>
    </>
  );
}
