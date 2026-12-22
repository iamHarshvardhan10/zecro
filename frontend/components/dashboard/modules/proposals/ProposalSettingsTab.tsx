"use client";

import { ExternalLink, Loader2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useApiData } from "@/hooks/useApiData";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { ProposalOptions } from "@/types/proposals";

import { STARTER_TEMPLATES } from "../documents/starterTemplates";
import { Banner } from "../inventory/shared";
import { errorMessage } from "./proposalOptions";

export function ProposalSettingsTab({ canManage }: { canManage: boolean }) {
  const { data, error } = useApiData(api.proposalOptions);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-80 rounded-2xl" />;
  return <Form options={data} canManage={canManage} />;
}

function Form({ options, canManage }: { options: ProposalOptions; canManage: boolean }) {
  const canDesign = usePermission("documents.view", "documents.manage");
  const s = options.settings;
  const [templates, setTemplates] = useState(options.templates);
  const [templateId, setTemplateId] = useState(s.templateId ?? "");
  const [prefix, setPrefix] = useState(s.prefix);
  const [validityDays, setValidityDays] = useState(String(s.validityDays));
  const [reminderDays, setReminderDays] = useState(String(s.reminderDays));
  const [emailMessage, setEmailMessage] = useState(s.emailMessage ?? "");
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const off = !canManage;
  const year = new Date().getFullYear();

  const createStarter = async () => {
    const starter = STARTER_TEMPLATES.find((t) => t.id === "proposal")!;
    setCreating(true);
    setNotice(null);
    try {
      const t = await api.createDocumentTemplate({
        name: "Proposal",
        category: "proposal",
        description: starter.description,
        content: starter.content,
        header: starter.header,
        footer: starter.footer,
        page: starter.page,
        fields: starter.fields,
      });
      setTemplates((list) => [{ id: t.id, name: t.name, category: t.category }, ...list]);
      setTemplateId(t.id);
      await api.updateProposalSettings({ templateId: t.id });
      setNotice({ tone: "success", text: "Proposal template created with your letterhead. Open it to add your logo, colours and standard sections." });
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setCreating(false);
    }
  };

  const save = async () => {
    setPending(true);
    setNotice(null);
    try {
      await api.updateProposalSettings({
        templateId: templateId || null,
        prefix: prefix.trim(),
        validityDays: Number(validityDays),
        reminderDays: Number(reminderDays),
        emailMessage: emailMessage.trim() || null,
      });
      setNotice({ tone: "success", text: "Proposal settings saved." });
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <SectionCard title="Design" description="Your proposal template: letterhead, colours, standard sections. Each proposal can also pick another.">
        <div className="grid gap-3">
          <SelectField
            aria-label="Default template"
            value={templateId}
            onChange={setTemplateId}
            disabled={off}
            options={[{ value: "", label: "Not chosen" }, ...templates.map((t) => ({ value: t.id, label: `${t.name}${t.category === "quotation" ? " (quotation)" : ""}` }))]}
          />
          <div className="flex flex-wrap gap-2">
            {templateId && (
              <Button size="sm" variant="outline" render={<Link href={`/dashboard/documents/templates/${templateId}`} />}>
                <ExternalLink /> Open in designer
              </Button>
            )}
            {canManage && canDesign && (
              <Button size="sm" variant="outline" onClick={() => void createStarter()} disabled={creating}>
                {creating ? <Loader2 className="animate-spin" /> : <Sparkles />} New from the ready-made design
              </Button>
            )}
          </div>
          <p className="text-xs text-ink-subtle">
            In the designer, a proposal template has “Proposal fields”: number, client, contact, address, GSTIN, valid until, totals in words, and the
            pricing table, which becomes the full itemised table with GST. You can also import your current Word proposal as a template.
          </p>
        </div>
      </SectionCard>

      <SectionCard title="Numbering & validity">
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField id="ps-prefix" label="Prefix" hint={`Next: ${prefix}${year}-${String(s.nextNumber).padStart(3, "0")}`}>
            <Input id="ps-prefix" value={prefix} maxLength={10} disabled={off} onChange={(e) => setPrefix(e.target.value)} />
          </FormField>
          <FormField id="ps-valid" label="Valid for (days)">
            <Input id="ps-valid" inputMode="numeric" value={validityDays} disabled={off} onChange={(e) => setValidityDays(e.target.value.replace(/\D/g, ""))} />
          </FormField>
          <FormField id="ps-remind" label="Remind after (days)" hint="0 = never">
            <Input id="ps-remind" inputMode="numeric" value={reminderDays} disabled={off} onChange={(e) => setReminderDays(e.target.value.replace(/\D/g, ""))} />
          </FormField>
        </div>
        <p className="mt-3 text-xs text-ink-subtle">
          Numbers start again at 001 each year. After the valid-until date the client can no longer accept online. If there’s no answer after the
          reminder days, the owner gets an email and a follow-up in the CRM.
        </p>
      </SectionCard>

      <SectionCard title="Email to the client" description="Used when sending, unless changed for that proposal." className="xl:col-span-2">
        <Textarea
          rows={6}
          value={emailMessage}
          disabled={off}
          maxLength={5000}
          onChange={(e) => setEmailMessage(e.target.value)}
          placeholder={"Dear …,\n\nThank you for the opportunity. Please find our proposal attached; you can read and accept it online with the button below.\n\nRegards,"}
        />
        <p className="mt-2 text-xs text-ink-subtle">Leave empty for a message that greets the contact by name. The “View & respond online” button is always added.</p>
      </SectionCard>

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
