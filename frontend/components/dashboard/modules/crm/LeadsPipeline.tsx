"use client";

import { CalendarDays } from "lucide-react";

import { KanbanBoard, type KanbanColumn } from "@/components/dashboard/common/KanbanBoard";
import { MoveToMenu } from "@/components/dashboard/common/MoveToMenu";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { LEAD_STAGES } from "@/constants/dashboard/status";
import { formatCompactCurrency, formatCurrency, formatDate } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { moveLead, selectLeads } from "@/redux/slices/crmSlice";
import type { Lead, LeadStage } from "@/types/dashboard";

const STAGE_ORDER: LeadStage[] = ["new", "qualified", "proposal", "negotiation", "won", "lost"];

const COLUMNS: KanbanColumn<LeadStage>[] = STAGE_ORDER.map((stage) => ({
  id: stage,
  label: LEAD_STAGES[stage].label,
  tone: LEAD_STAGES[stage].tone,
}));

export function LeadsPipeline() {
  const dispatch = useAppDispatch();
  const leads = useAppSelector(selectLeads);

  const move = (id: string, stage: LeadStage) => dispatch(moveLead({ id, stage }));

  return (
    <KanbanBoard
      columns={COLUMNS}
      items={leads}
      getItemId={(lead) => lead.id}
      getColumnId={(lead) => lead.stage}
      onMove={move}
      renderColumnMeta={(items: Lead[]) =>
        formatCompactCurrency(items.reduce((sum, lead) => sum + lead.value, 0))
      }
      renderCard={(lead) => (
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">{lead.title}</p>
              <p className="truncate text-xs text-ink-muted">
                {lead.company} · {lead.contact}
              </p>
            </div>
            <MoveToMenu
              current={lead.stage}
              options={COLUMNS}
              onMove={(stage) => move(lead.id, stage)}
            />
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink">{formatCurrency(lead.value)}</span>
            <span className="text-ink-subtle">{lead.probability}% likely</span>
          </div>
          <div className="flex items-center justify-between text-xs text-ink-subtle">
            <span className="flex items-center gap-1">
              <CalendarDays className="size-3" aria-hidden />
              {formatDate(lead.expectedClose)}
            </span>
            <UserAvatar name={lead.owner} size="sm" />
          </div>
        </div>
      )}
    />
  );
}
