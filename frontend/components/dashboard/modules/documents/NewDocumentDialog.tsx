"use client";

import { ArrowLeft, FileText, FileUp, Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { DocumentCategory, TemplateDetail, TemplateSummary } from "@/types/documents";

import { CATEGORY_META, CATEGORY_OPTIONS, errorMessage } from "./documentOptions";
import { importDocx } from "./editor/docxImport";
import { builtInValues, customValues, fillFieldsInHtml } from "./editor/fields";
import { BLANK_PAGE } from "./starterTemplates";

type NewDocumentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Start straight from this template. */
  templateId?: string;
};

export function NewDocumentDialog(props: NewDocumentDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        {props.open && <NewDocumentFlow {...props} />}
      </DialogContent>
    </Dialog>
  );
}

type Step = { kind: "choose" } | { kind: "template"; template: TemplateDetail } | { kind: "blank" };

function NewDocumentFlow({ templateId }: NewDocumentDialogProps) {
  const router = useRouter();
  const session = useSession();
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const [templates, setTemplates] = useState<TemplateSummary[] | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(templateId ?? null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const openTemplate = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      setStep({ kind: "template", template: await api.documentTemplate(id) });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  // Opened for one template: go straight to its form. Otherwise list the templates to choose from.
  useEffect(() => {
    let cancelled = false;
    if (templateId) {
      api.documentTemplate(templateId).then(
        (template) => !cancelled && setStep({ kind: "template", template }),
        (err) => {
          if (cancelled) return;
          setError(errorMessage(err));
          setBusy(null);
        },
      );
    } else {
      api.documentTemplates().then(
        (list) => !cancelled && setTemplates(list),
        (err) => !cancelled && setError(errorMessage(err)),
      );
    }
    return () => {
      cancelled = true;
    };
  }, [templateId]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = templates ?? [];
    return q
      ? list.filter((t) => [t.name, t.description, CATEGORY_META[t.category].label].some((v) => v?.toLowerCase().includes(q)))
      : list;
  }, [templates, query]);

  const importWord = async (file: File | undefined) => {
    if (!file) return;
    setBusy("import");
    setError(null);
    try {
      const imported = await importDocx(file);
      const doc = await api.createDocument({ ...imported, category: "other" as DocumentCategory, fields: [] });
      router.push(`/dashboard/documents/${doc.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(null);
    }
  };

  if (step.kind === "template") {
    return (
      <FromTemplateForm
        template={step.template}
        onBack={templateId ? undefined : () => setStep({ kind: "choose" })}
        onCreate={async (title, typed) => {
          const t = step.template;
          const values = { ...builtInValues(session), ...customValues(t.fields, typed) };
          const doc = await api.createDocument({
            title,
            category: t.category,
            templateId: t.id,
            content: fillFieldsInHtml(t.content, values),
            header: fillFieldsInHtml(t.header, values),
            footer: fillFieldsInHtml(t.footer, values),
            page: t.page,
            fields: t.fields,
          });
          router.push(`/dashboard/documents/${doc.id}`);
        }}
      />
    );
  }

  if (step.kind === "blank") {
    return (
      <BlankForm
        onBack={() => setStep({ kind: "choose" })}
        onCreate={async (title, category) => {
          const doc = await api.createDocument({ title, category, page: BLANK_PAGE });
          router.push(`/dashboard/documents/${doc.id}`);
        }}
      />
    );
  }

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>New document</DialogTitle>
        <DialogDescription>Start from one of your templates, a blank page, or a Word file you already have.</DialogDescription>
      </DialogHeader>

      {templateId ? (
        <div className="flex items-center gap-2 py-8 text-sm text-ink-muted">
          <Loader2 className="size-4 animate-spin" /> Opening template…
        </div>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <SourceCard
              icon={FileText}
              title="Blank document"
              description="An empty A4 page."
              onClick={() => setStep({ kind: "blank" })}
              disabled={!!busy}
            />
            <SourceCard
              icon={busy === "import" ? Loader2 : FileUp}
              spin={busy === "import"}
              title={busy === "import" ? "Importing…" : "Import a Word file"}
              description="Open a .docx and keep editing it here."
              onClick={() => fileInput.current?.click()}
              disabled={!!busy}
            />
            <input
              ref={fileInput}
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => {
                void importWord(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>

          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-ink">Your templates</p>
              {templates && templates.length > 5 && (
                <div className="relative w-48">
                  <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-subtle" />
                  <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" className="h-8 pl-8" />
                </div>
              )}
            </div>
            {templates === null && !error ? (
              <p className="flex items-center gap-2 py-4 text-sm text-ink-muted">
                <Loader2 className="size-4 animate-spin" /> Loading templates…
              </p>
            ) : shown.length === 0 ? (
              <p className="rounded-lg bg-surface px-3 py-4 text-sm text-ink-muted">
                {templates?.length
                  ? "No template matches your search."
                  : "No templates yet. Design one under the Templates tab (proposal, salary slip…) to reuse your organization’s style."}
              </p>
            ) : (
              <ul className="grid max-h-72 gap-1.5 overflow-y-auto pr-1">
                {shown.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => void openTemplate(t.id)}
                      className="flex w-full items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-left transition hover:border-brand-purple hover:bg-brand-purple-soft/30 disabled:opacity-60"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{t.name}</span>
                        <span className="block truncate text-xs text-ink-muted">
                          {t.description || `${t.fieldCount} field${t.fieldCount === 1 ? "" : "s"} to fill`}
                        </span>
                      </span>
                      {busy === t.id ? (
                        <Loader2 className="size-4 animate-spin text-ink-muted" />
                      ) : (
                        <StatusPill {...CATEGORY_META[t.category]} />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

function SourceCard({
  icon: Icon,
  title,
  description,
  onClick,
  disabled,
  spin,
}: {
  icon: typeof FileText;
  title: string;
  description: string;
  onClick: () => void;
  disabled?: boolean;
  spin?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-start gap-3 rounded-xl border border-border p-3 text-left transition hover:border-brand-purple hover:bg-brand-purple-soft/30 disabled:opacity-60"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface">
        <Icon className={spin ? "size-4 animate-spin" : "size-4"} />
      </span>
      <span>
        <span className="block text-sm font-medium text-ink">{title}</span>
        <span className="block text-xs text-ink-muted">{description}</span>
      </span>
    </button>
  );
}

function FromTemplateForm({
  template,
  onBack,
  onCreate,
}: {
  template: TemplateDetail;
  onBack?: () => void;
  onCreate: (title: string, typed: Record<string, string>) => Promise<void>;
}) {
  const [title, setTitle] = useState(template.name);
  const [titleTouched, setTitleTouched] = useState(false);
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries(template.fields.map((f) => [f.key, f.defaultValue])),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // "Salary slip – Asha Patel": follow the first text field until the title is edited by hand.
  const firstText = template.fields.find((f) => f.type === "text");
  const autoTitle = firstText && typed[firstText.key]?.trim() ? `${template.name} – ${typed[firstText.key].trim()}` : template.name;
  const shownTitle = titleTouched ? title : autoTitle;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!shownTitle.trim()) {
      setError("Give the document a title");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onCreate(shownTitle.trim().slice(0, 150), typed);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{template.name}</DialogTitle>
        <DialogDescription>
          {template.fields.length
            ? "Fill in what you know now. Anything left blank stays in the document as a field you can fill later."
            : "This template has no fill-in fields. You can edit everything after creating the document."}
        </DialogDescription>
      </DialogHeader>

      <FormField id="doc-title" label="Document title">
        <Input
          id="doc-title"
          value={shownTitle}
          maxLength={150}
          onChange={(e) => {
            setTitleTouched(true);
            setTitle(e.target.value);
          }}
        />
      </FormField>

      {template.fields.length > 0 && (
        <div className="grid gap-3 rounded-xl bg-surface p-3 sm:grid-cols-2">
          {template.fields.map((f) => {
            const id = `field-${f.key}`;
            const set = (value: string) => setTyped((t) => ({ ...t, [f.key]: value }));
            return (
              <FormField key={f.key} id={id} label={f.label} className={f.type === "multiline" ? "sm:col-span-2" : undefined}>
                {f.type === "multiline" ? (
                  <Textarea id={id} rows={3} value={typed[f.key] ?? ""} onChange={(e) => set(e.target.value)} className="bg-white" />
                ) : (
                  <Input
                    id={id}
                    type={f.type === "date" ? "date" : "text"}
                    inputMode={f.type === "number" ? "decimal" : undefined}
                    value={typed[f.key] ?? ""}
                    onChange={(e) => set(e.target.value)}
                    className="bg-white"
                  />
                )}
              </FormField>
            );
          })}
        </div>
      )}
      <p className="text-xs text-ink-subtle">Your organization’s name, address, today’s date and your name are filled in automatically.</p>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}

      <DialogFooter>
        {onBack && (
          <Button type="button" variant="outline" onClick={onBack} disabled={pending}>
            <ArrowLeft /> Back
          </Button>
        )}
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Create document
        </Button>
      </DialogFooter>
    </form>
  );
}

function BlankForm({
  onBack,
  onCreate,
}: {
  onBack: () => void;
  onCreate: (title: string, category: DocumentCategory) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DocumentCategory>("other");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Give the document a title");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onCreate(title.trim(), category);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Blank document</DialogTitle>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <FormField id="blank-title" label="Title" error={error ?? undefined}>
          <Input id="blank-title" autoFocus value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <FormField id="blank-category" label="Category">
          <SelectField id="blank-category" value={category} onChange={setCategory} options={CATEGORY_OPTIONS} />
        </FormField>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack} disabled={pending}>
          <ArrowLeft /> Back
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Create
        </Button>
      </DialogFooter>
    </form>
  );
}
