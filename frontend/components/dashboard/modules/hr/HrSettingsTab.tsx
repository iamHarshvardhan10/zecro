"use client";

import { ArrowDown, ArrowUp, ExternalLink, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { usePermission } from "@/hooks/useSession";
import { ApiError, api } from "@/lib/api";
import type { TemplateSummary } from "@/types/documents";
import type { HrSettings, LetterKind, TaskTemplate } from "@/types/hr";

import { STARTER_TEMPLATES } from "../documents/starterTemplates";
import { Banner } from "../inventory/shared";
import { LETTERS, OWNERS, errorMessage } from "./hrOptions";

const load = () => Promise.all([api.hrSettings(), api.documentTemplates().catch(() => [] as TemplateSummary[])]);

// Which ready-made design each letter starts from.
const STARTER_FOR: Record<Exclude<LetterKind, "other">, string> = {
  offer: "offer_letter",
  appointment: "appointment_letter",
  confirmation: "confirmation_letter",
  relieving: "relieving_letter",
  experience: "experience_letter",
};

export function HrSettingsTab({ canManage }: { canManage: boolean }) {
  const { data, error } = useApiData(load);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  return <Form settings={data[0]} templates={data[1]} canManage={canManage} />;
}

function Form({ settings, templates: initialTemplates, canManage }: { settings: HrSettings; templates: TemplateSummary[]; canManage: boolean }) {
  const canDesign = usePermission("documents.view", "documents.manage");
  const [probationMonths, setProbationMonths] = useState(String(settings.probationMonths));
  const [noticePeriodDays, setNoticePeriodDays] = useState(String(settings.noticePeriodDays));
  const [onboarding, setOnboarding] = useState<TaskTemplate[]>(settings.onboardingTasks);
  const [offboarding, setOffboarding] = useState<TaskTemplate[]>(settings.offboardingTasks);
  const [letters, setLetters] = useState(settings.letterTemplates);
  const [templates, setTemplates] = useState(initialTemplates);
  const [creating, setCreating] = useState<LetterKind | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  const off = !canManage;

  const letterTemplates = templates.filter((t) => ["offer_letter", "letter", "contract", "other"].includes(t.category));

  const createStarter = async (kind: Exclude<LetterKind, "other">) => {
    const starter = STARTER_TEMPLATES.find((s) => s.id === STARTER_FOR[kind]);
    if (!starter) return;
    setCreating(kind);
    setNotice(null);
    try {
      const t = await api.createDocumentTemplate({
        name: starter.name,
        category: starter.category,
        description: starter.description,
        content: starter.content,
        header: starter.header,
        footer: starter.footer,
        page: starter.page,
        fields: starter.fields,
      });
      setTemplates((list) => [{ id: t.id, name: t.name, category: t.category } as TemplateSummary, ...list]);
      const next = { ...letters, [kind]: t.id };
      setLetters(next);
      await api.updateHrSettings({ letterTemplates: next });
      setNotice({ tone: "success", text: `${starter.name} template created with your letterhead. Open it to adjust the wording.` });
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setCreating(null);
    }
  };

  const save = async () => {
    const clean = (list: TaskTemplate[]) => list.map((t) => ({ ...t, title: t.title.trim() })).filter((t) => t.title);
    setPending(true);
    setNotice(null);
    try {
      const saved = await api.updateHrSettings({
        probationMonths: Number(probationMonths),
        noticePeriodDays: Number(noticePeriodDays),
        onboardingTasks: clean(onboarding),
        offboardingTasks: clean(offboarding),
        letterTemplates: letters,
      });
      setOnboarding(saved.onboardingTasks);
      setOffboarding(saved.offboardingTasks);
      setNotice({ tone: "success", text: "People settings saved. New checklists use these tasks; ones already started don’t change." });
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof ApiError ? err.message : errorMessage(err) });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <SectionCard title="Probation & notice" description="Defaults for new employees; each record can differ.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="hs-prob" label="Probation (months)" hint="0 = confirmed from day one">
            <Input id="hs-prob" inputMode="numeric" className="w-28" value={probationMonths} disabled={off} onChange={(e) => setProbationMonths(e.target.value.replace(/\D/g, ""))} />
          </FormField>
          <FormField id="hs-notice" label="Notice period (days)">
            <Input id="hs-notice" inputMode="numeric" className="w-28" value={noticePeriodDays} disabled={off} onChange={(e) => setNoticePeriodDays(e.target.value.replace(/\D/g, ""))} />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard title="Letters" description="The template each letter is made from. Letters fill in the employee’s details.">
        <ul className="grid gap-3">
          {LETTERS.map((l) => {
            const kind = l.value as Exclude<LetterKind, "other">;
            const chosen = letterTemplates.find((t) => t.id === letters[kind]);
            return (
              <li key={l.value} className="grid gap-1.5 sm:grid-cols-[10rem_1fr_auto] sm:items-center">
                <span className="text-sm">
                  {l.label}
                  <span className="block text-xs text-ink-subtle">{l.when}</span>
                </span>
                <SelectField
                  aria-label={`${l.label} template`}
                  value={letters[kind] ?? ""}
                  disabled={off}
                  onChange={(id) => setLetters((s) => ({ ...s, [kind]: id || null }))}
                  options={[{ value: "", label: "Not chosen" }, ...letterTemplates.map((t) => ({ value: t.id, label: t.name }))]}
                />
                <span className="flex gap-1">
                  {chosen ? (
                    <Button size="sm" variant="ghost" render={<Link href={`/dashboard/documents/templates/${chosen.id}`} />}>
                      <ExternalLink /> Edit
                    </Button>
                  ) : (
                    canManage &&
                    canDesign && (
                      <Button size="sm" variant="outline" disabled={creating !== null} onClick={() => void createStarter(kind)}>
                        {creating === kind ? <Loader2 className="animate-spin" /> : <Sparkles />} Ready-made
                      </Button>
                    )
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        {!canDesign && <p className="mt-3 text-xs text-ink-muted">Designing templates needs Documents access.</p>}
      </SectionCard>

      <TaskList title="Joining checklist" description="Days are counted from the joining date (−7 = a week before)." tasks={onboarding} onChange={setOnboarding} disabled={off} />
      <TaskList title="Leaving checklist" description="Days are counted from the last working day." tasks={offboarding} onChange={setOffboarding} disabled={off} />

      {notice && (
        <div className="xl:col-span-2">
          <Banner tone={notice.tone}>{notice.text}</Banner>
        </div>
      )}
      {canManage && (
        <div className="flex justify-end xl:col-span-2">
          <Button className="rounded-full" onClick={() => void save()} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Save settings
          </Button>
        </div>
      )}
    </div>
  );
}

function TaskList({
  title,
  description,
  tasks,
  onChange,
  disabled,
}: {
  title: string;
  description: string;
  tasks: TaskTemplate[];
  onChange: (t: TaskTemplate[]) => void;
  disabled: boolean;
}) {
  const update = (i: number, patch: Partial<TaskTemplate>) => onChange(tasks.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const move = (i: number, by: number) => {
    const next = [...tasks];
    const [t] = next.splice(i, 1);
    next.splice(i + by, 0, t);
    onChange(next);
  };
  return (
    <SectionCard title={title} description={description}>
      <ul className="grid gap-1.5">
        {tasks.map((t, i) => (
          <li key={i} className="grid grid-cols-[1fr_7rem_4.5rem_auto] items-center gap-1.5">
            <Input aria-label="Task" value={t.title} maxLength={200} disabled={disabled} onChange={(e) => update(i, { title: e.target.value })} className="h-8" />
            <SelectField aria-label="Owner" className="h-8" value={t.owner} disabled={disabled} onChange={(owner) => update(i, { owner })} options={OWNERS} />
            <Input
              aria-label="Due (days)"
              className="h-8 text-right"
              inputMode="numeric"
              disabled={disabled}
              value={String(t.dueDays)}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^\d-]/g, "");
                update(i, { dueDays: raw === "" || raw === "-" ? 0 : Math.max(-365, Math.min(365, Number(raw))) });
              }}
            />
            {!disabled && (
              <span className="flex">
                <Button variant="ghost" size="icon-xs" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp />
                </Button>
                <Button variant="ghost" size="icon-xs" aria-label="Move down" disabled={i === tasks.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown />
                </Button>
                <Button variant="ghost" size="icon-xs" aria-label="Remove task" onClick={() => onChange(tasks.filter((_, j) => j !== i))}>
                  <Trash2 />
                </Button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {!disabled && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => onChange([...tasks, { title: "", owner: "hr", dueDays: 0 }])}>
          <Plus /> Add task
        </Button>
      )}
    </SectionCard>
  );
}
