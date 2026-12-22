"use client";

import type { Editor } from "@tiptap/react";
import {
  ArrowLeft,
  Braces,
  ChevronDown,
  CircleAlert,
  Download,
  FilePlus2,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Ruler,
  Send,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type {
  DocumentCategory,
  DocumentDetail,
  DocumentEmailRecord,
  DocumentStatus,
  PageSettings,
  TemplateDetail,
  TemplateField,
} from "@/types/documents";

import { CATEGORY_OPTIONS, DOCUMENT_STATUS_META, errorMessage } from "../documentOptions";
import { NewDocumentDialog } from "../NewDocumentDialog";
import { DocumentCanvas, useDocumentEditors, type Band } from "./DocumentCanvas";
import { DocumentSidePanel } from "./DocumentSidePanel";
import { ProposalSectionsPanel } from "./ProposalSectionsPanel";
import { FieldsPanel } from "./FieldsPanel";
import { BUILT_IN_FIELDS, PAGE_FIELDS, isPageField, type FieldRef } from "./fields";
import { PageSetupDialog } from "./PageSetupDialog";
import { SendDocumentDialog } from "./SendDocumentDialog";
import { Toolbar } from "./Toolbar";

type Kind = "template" | "document";
type Loaded = { kind: "template"; data: TemplateDetail } | { kind: "document"; data: DocumentDetail };

/** The editor page for a template or a document (id from the URL). */
export function DocumentStudio({ kind }: { kind: Kind }) {
  const { id } = useParams<{ id: string }>();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load =
      kind === "template"
        ? api.documentTemplate(id).then((data) => ({ kind, data }) as Loaded)
        : api.document(id).then((data) => ({ kind, data }) as Loaded);
    load.then(
      (result) => !cancelled && setLoaded(result),
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [kind, id]);

  if (error) {
    return (
      <div className="rounded-2xl border border-border bg-white">
        <EmptyState
          title={kind === "template" ? "Template not available" : "Document not available"}
          description={error}
          action={
            <Button variant="outline" size="sm" render={<Link href="/dashboard/documents" />}>
              <ArrowLeft /> Back to documents
            </Button>
          }
        />
      </div>
    );
  }
  if (!loaded) return <Skeleton className="h-[calc(100dvh-7.5rem)] min-h-[560px] rounded-2xl" />;
  return <Studio key={loaded.data.id} loaded={loaded} />;
}

type Meta = { name: string; category: DocumentCategory; page: PageSettings; fields: TemplateField[] };
type DirtyKey = Band | keyof Meta;
type SaveState = "saved" | "unsaved" | "saving" | "error";

const ZOOMS = [0.5, 0.75, 0.9, 1, 1.25, 1.5];

/** Fields still in the editors, in order, excluding page numbers. */
function remainingFields(editors: Record<Band, Editor | null>): FieldRef[] {
  const found = new Map<string, string>();
  for (const band of ["header", "content", "footer"] as Band[]) {
    editors[band]?.state.doc.descendants((node) => {
      if (node.type.name === "field" && !isPageField(node.attrs.key) && !found.has(node.attrs.key)) {
        found.set(node.attrs.key, node.attrs.label || node.attrs.key);
      }
    });
  }
  return [...found].map(([key, label]) => ({ key, label }));
}

function Studio({ loaded }: { loaded: Loaded }) {
  const { kind, data } = loaded;
  const canManage = usePermission("documents.manage");
  const canSend = usePermission("documents.send");

  const [meta, setMeta] = useState<Meta>({
    name: kind === "template" ? loaded.data.name : loaded.data.title,
    category: data.category,
    page: data.page,
    fields: data.fields,
  });
  const metaRef = useRef(meta);
  const html = useRef<Record<Band, string>>({ content: data.content, header: data.header, footer: data.footer });
  const dirty = useRef(new Set<DirtyKey>());
  const saveChain = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [remaining, setRemaining] = useState<FieldRef[]>([]);
  const [emails, setEmails] = useState<DocumentEmailRecord[]>(kind === "document" ? loaded.data.emails : []);
  const [docStatus, setDocStatus] = useState<DocumentStatus | null>(kind === "document" ? loaded.data.status : null);
  // Only rendered in the browser (after the document loads); smaller screens start zoomed out.
  const [zoom, setZoom] = useState(() => {
    const w = typeof window === "undefined" ? 1600 : window.innerWidth;
    return w < 900 ? 0.5 : w < 1400 ? 0.75 : 1;
  });
  const [panelOpen, setPanelOpen] = useState(() => typeof window === "undefined" || window.innerWidth >= 1100);
  const [pageSetupOpen, setPageSetupOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [useTemplateOpen, setUseTemplateOpen] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);

  // ---------- Saving ----------

  /** Saves whatever changed. Calls are queued, so the latest edits always win. */
  const saveNow = useCallback((): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    saveChain.current = saveChain.current.then(async () => {
      const keys = [...dirty.current];
      if (!keys.length) return;
      const current = metaRef.current;
      if (keys.includes("name") && !current.name.trim()) {
        setSaveState("error");
        setSaveError(`Give the ${kind} a name`);
        return;
      }
      dirty.current.clear();
      const patch: Record<string, unknown> = {};
      for (const key of keys) {
        if (key === "content" || key === "header" || key === "footer") patch[key] = html.current[key];
        else if (key === "name") patch[kind === "template" ? "name" : "title"] = current.name.trim();
        else patch[key] = current[key];
      }
      setSaveState("saving");
      try {
        if (kind === "template") await api.updateDocumentTemplate(data.id, patch);
        else await api.updateDocument(data.id, patch);
        setSaveError(null);
        setSaveState(dirty.current.size ? "unsaved" : "saved");
      } catch (err) {
        keys.forEach((k) => dirty.current.add(k));
        setSaveState("error");
        setSaveError(errorMessage(err));
        throw err;
      }
    });
    // Callers that await get the error; the queue itself keeps going.
    const result = saveChain.current;
    saveChain.current = result.catch(() => {});
    return result;
  }, [data.id, kind]);

  const markDirty = useCallback(
    (key: DirtyKey) => {
      dirty.current.add(key);
      setSaveState("unsaved");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void saveNow().catch(() => {}), 1500);
    },
    [saveNow],
  );

  const updateMeta = <K extends keyof Meta>(key: K, value: Meta[K]) => {
    metaRef.current = { ...metaRef.current, [key]: value };
    setMeta(metaRef.current);
    markDirty(key);
  };

  // ---------- Editors ----------

  const editorsRef = useRef<Record<Band, Editor | null>>({ header: null, content: null, footer: null });
  const refreshRemaining = useCallback(() => {
    const next = remainingFields(editorsRef.current);
    setRemaining((prev) => (prev.map((f) => f.key + f.label).join() === next.map((f) => f.key + f.label).join() ? prev : next));
  }, []);

  const onChange = useCallback(
    (band: Band, value: string) => {
      html.current[band] = value;
      markDirty(band);
      refreshRemaining();
    },
    [markDirty, refreshRemaining],
  );

  const [initialHtml] = useState(() => ({ content: data.content, header: data.header, footer: data.footer }));
  const { editors, active, activeEditor } = useDocumentEditors({ initial: initialHtml, editable: canManage, onChange });
  useEffect(() => {
    editorsRef.current = editors;
    refreshRemaining();
  }, [editors.header, editors.content, editors.footer]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ctrl/Cmd + S saves; leaving with unsaved changes asks first; navigating away saves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveNow().catch(() => {});
      }
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (dirty.current.size) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
      void saveNow().catch(() => {});
    };
  }, [saveNow]);

  // ---------- Actions ----------

  const download = async (format: "pdf" | "docx") => {
    setDownloading(format);
    setNotice(null);
    try {
      await saveNow();
      if (kind === "template") await api.downloadDocumentTemplate(data.id, format);
      else await api.downloadDocument(data.id, format);
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setDownloading(null);
    }
  };

  const fill = (values: Record<string, string>) => {
    Object.values(editors).forEach((e) => e?.commands.fillFields(values));
  };

  const insertMenu: FieldRef[] = active === "content" ? (kind === "template" ? [...meta.fields, ...BUILT_IN_FIELDS] : []) : PAGE_FIELDS;

  const statusText = {
    saved: "Saved",
    unsaved: "Unsaved changes",
    saving: "Saving…",
    error: saveError ?? "Couldn't save",
  }[saveState];

  return (
    <div className="flex h-[calc(100dvh-7.5rem)] min-h-[560px] flex-col overflow-hidden rounded-2xl border border-border bg-white">
      {/* Title bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back to documents"
          render={<Link href={`/dashboard/documents${kind === "template" ? "?tab=templates" : ""}`} />}
        >
          <ArrowLeft />
        </Button>
        <span className="hidden text-xs text-ink-subtle sm:inline">{kind === "template" ? "Template" : "Document"}</span>
        <input
          value={meta.name}
          onChange={(e) => updateMeta("name", e.target.value)}
          readOnly={!canManage}
          maxLength={150}
          aria-label={kind === "template" ? "Template name" : "Document title"}
          placeholder={kind === "template" ? "Template name" : "Document title"}
          className="min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 text-base font-medium text-ink outline-none hover:bg-surface focus:bg-surface sm:max-w-md"
        />
        <SelectField
          value={meta.category}
          onChange={(c) => updateMeta("category", c)}
          options={CATEGORY_OPTIONS}
          disabled={!canManage}
          aria-label="Category"
          className="h-8 w-36"
        />
        {docStatus && <StatusPill {...DOCUMENT_STATUS_META[docStatus]} />}
        <span
          className={cn(
            "flex items-center gap-1 text-xs",
            saveState === "error" ? "text-red-600" : "text-ink-subtle",
          )}
          role="status"
        >
          {saveState === "saving" && <Loader2 className="size-3 animate-spin" />}
          {saveState === "error" && <CircleAlert className="size-3" />}
          {canManage ? statusText : "View only"}
        </span>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <SelectField
            value={String(zoom)}
            onChange={(z) => setZoom(Number(z))}
            options={ZOOMS.map((z) => ({ value: String(z), label: `${Math.round(z * 100)}%` }))}
            aria-label="Zoom"
            className="h-8 w-20"
          />
          {canManage && (
            <Button variant="outline" size="sm" onClick={() => setPageSetupOpen(true)}>
              <Ruler /> Page setup
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={!!downloading} />}>
              {downloading ? <Loader2 className="animate-spin" /> : <Download />}
              {downloading ? `Preparing ${downloading.toUpperCase()}…` : "Download"}
              <ChevronDown className="opacity-50" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => void download("pdf")}>PDF</DropdownMenuItem>
              <DropdownMenuItem onClick={() => void download("docx")}>Word (.docx)</DropdownMenuItem>
              {kind === "template" && (
                <>
                  <DropdownMenuSeparator />
                  <p className="px-1.5 py-1 text-[11px] text-ink-subtle">Fields show as [placeholders].</p>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {kind === "template" ? (
            <Button
              size="sm"
              onClick={() => {
                void saveNow().catch(() => {});
                setUseTemplateOpen(true);
              }}
            >
              <FilePlus2 /> Create document
            </Button>
          ) : (
            canSend && (
              <Button size="sm" onClick={() => setSendOpen(true)}>
                <Send /> Email
              </Button>
            )
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={panelOpen ? "Hide side panel" : "Show side panel"}
            onClick={() => setPanelOpen((o) => !o)}
          >
            {panelOpen ? <PanelRightClose /> : <PanelRightOpen />}
          </Button>
        </div>
      </div>

      {canManage && (
        <Toolbar editor={activeEditor} onError={(text) => setNotice({ tone: "error", text })}>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={!insertMenu.length}
              render={<Button variant="ghost" size="sm" className="font-normal" />}
            >
              <Braces /> {active === "content" ? "Insert field" : "Page number"}
              <ChevronDown className="opacity-50" />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="max-h-80 w-60">
              {insertMenu.map((ref) => (
                <DropdownMenuItem key={ref.key} onClick={() => activeEditor?.chain().focus().insertField(ref).run()}>
                  {ref.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </Toolbar>
      )}

      {notice && (
        <div
          role="alert"
          className={cn(
            "flex items-center gap-2 px-4 py-2 text-sm",
            notice.tone === "error" ? "bg-red-50 text-red-700" : "bg-brand-lime-soft text-[#55700a]",
          )}
        >
          <span className="flex-1">{notice.text}</span>
          <Button variant="ghost" size="icon-xs" aria-label="Dismiss" onClick={() => setNotice(null)}>
            <X />
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <DocumentCanvas editors={editors} active={active} page={meta.page} zoom={zoom} />
        {panelOpen && (
          <aside className="w-80 shrink-0 overflow-y-auto border-l border-border bg-white p-4">
            {kind === "template" ? (
              <FieldsPanel
                fields={meta.fields}
                onChange={(fields) => updateMeta("fields", fields)}
                editors={editors}
                activeEditor={activeEditor}
                activeBand={active}
                editable={canManage}
                category={meta.category}
              />
            ) : (
              <div className="grid gap-6">
                <DocumentSidePanel
                  remaining={remaining}
                  fieldDefs={meta.fields}
                  onFill={fill}
                  emails={emails}
                  editable={canManage}
                />
                {meta.category === "proposal" && <ProposalSectionsPanel editor={editors.content} editable={canManage} />}
              </div>
            )}
          </aside>
        )}
      </div>

      <PageSetupDialog
        open={pageSetupOpen}
        onOpenChange={setPageSetupOpen}
        page={meta.page}
        onSave={(page) => updateMeta("page", page)}
      />
      {kind === "document" && (
        <SendDocumentDialog
          open={sendOpen}
          onOpenChange={setSendOpen}
          documentId={data.id}
          title={meta.name}
          category={meta.category}
          unfilled={remaining.length}
          beforeSend={saveNow}
          onSent={(result) => {
            setEmails((list) => [result.email, ...list]);
            if (result.delivered) {
              setDocStatus("sent");
              setNotice({ tone: "success", text: result.message });
            }
          }}
        />
      )}
      {kind === "template" && (
        <NewDocumentDialog open={useTemplateOpen} onOpenChange={setUseTemplateOpen} templateId={data.id} />
      )}
    </div>
  );
}
