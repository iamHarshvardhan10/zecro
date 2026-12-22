"use client";

import { Check, FileText, FileUp, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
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
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { DocumentCategory, TemplateInput } from "@/types/documents";

import { CATEGORY_OPTIONS, errorMessage } from "./documentOptions";
import { importDocx, type ImportedDocx } from "./editor/docxImport";
import { BLANK_PAGE, STARTER_TEMPLATES } from "./starterTemplates";

type Source = { kind: "blank" } | { kind: "starter"; id: string } | { kind: "word"; file: File; imported: ImportedDocx };

export function NewTemplateDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        {open && <NewTemplateForm onOpenChange={onOpenChange} />}
      </DialogContent>
    </Dialog>
  );
}

function NewTemplateForm({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [source, setSource] = useState<Source>({ kind: "starter", id: STARTER_TEMPLATES[0].id });
  const [name, setName] = useState(STARTER_TEMPLATES[0].name);
  const [category, setCategory] = useState<DocumentCategory>(STARTER_TEMPLATES[0].category);
  const [nameTouched, setNameTouched] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const pick = (next: Source, suggestedName: string, suggestedCategory: DocumentCategory) => {
    setSource(next);
    if (!nameTouched) setName(suggestedName);
    setCategory(suggestedCategory);
    setError(null);
  };

  const importWord = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    setError(null);
    try {
      const imported = await importDocx(file);
      pick({ kind: "word", file, imported }, imported.title, category);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setImporting(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Give the template a name");
      return;
    }
    let body: TemplateInput;
    if (source.kind === "starter") {
      const s = STARTER_TEMPLATES.find((t) => t.id === source.id)!;
      body = { content: s.content, header: s.header, footer: s.footer, page: s.page, fields: s.fields, description: s.description };
    } else if (source.kind === "word") {
      const { content, header, footer, page } = source.imported;
      body = { content, header, footer, page, fields: [] };
    } else {
      body = { content: "", header: "", footer: "", page: BLANK_PAGE, fields: [] };
    }
    setPending(true);
    setError(null);
    try {
      const template = await api.createDocumentTemplate({ ...body, name: name.trim(), category });
      onOpenChange(false);
      router.push(`/dashboard/documents/templates/${template.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>New template</DialogTitle>
        <DialogDescription>
          Design your organization’s own look once (fonts, colours, letterhead, tables) and reuse it for every document.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-2">
        <p className="text-xs text-ink-muted">Start from</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {STARTER_TEMPLATES.map((s) => (
            <Choice
              key={s.id}
              selected={source.kind === "starter" && source.id === s.id}
              title={s.name}
              description={s.description}
              onClick={() => pick({ kind: "starter", id: s.id }, s.name, s.category)}
            />
          ))}
          <Choice
            selected={source.kind === "blank"}
            icon={FileText}
            title="Blank page"
            description="Design it from scratch."
            onClick={() => pick({ kind: "blank" }, "", category)}
          />
          <Choice
            selected={source.kind === "word"}
            icon={importing ? Loader2 : FileUp}
            spin={importing}
            title={source.kind === "word" ? source.file.name : importing ? "Reading the file…" : "Your Word file"}
            description={
              source.kind === "word"
                ? "Imported. Add fields to it in the designer."
                : "Upload an existing .docx (e.g. your current salary slip)."
            }
            onClick={() => fileInput.current?.click()}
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
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <FormField id="template-name" label="Template name">
          <Input
            id="template-name"
            value={name}
            maxLength={150}
            onChange={(e) => {
              setNameTouched(true);
              setName(e.target.value);
            }}
          />
        </FormField>
        <FormField id="template-category" label="Category">
          <SelectField id="template-category" value={category} onChange={setCategory} options={CATEGORY_OPTIONS} />
        </FormField>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || importing}>
          {pending && <Loader2 className="animate-spin" />}
          Open in designer
        </Button>
      </DialogFooter>
    </form>
  );
}

function Choice({
  selected,
  title,
  description,
  onClick,
  icon: Icon,
  spin,
}: {
  selected: boolean;
  title: string;
  description: string;
  onClick: () => void;
  icon?: typeof FileText;
  spin?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "relative flex items-start gap-3 rounded-xl border p-3 text-left transition",
        selected ? "border-brand-purple bg-brand-purple-soft/40" : "border-border hover:border-brand-purple/60",
      )}
    >
      {Icon && (
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface">
          <Icon className={spin ? "size-4 animate-spin" : "size-4"} />
        </span>
      )}
      <span className="min-w-0 pr-5">
        <span className="block truncate text-sm font-medium text-ink">{title}</span>
        <span className="block text-xs text-ink-muted">{description}</span>
      </span>
      {selected && <Check className="absolute top-3 right-3 size-4 text-[#7a3fc4]" />}
    </button>
  );
}
