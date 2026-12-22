"use client";

import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import type { PageSettings } from "@/types/documents";

import { documentExtensions } from "./extensions";
import { GOOGLE_FONTS_HREF } from "./fonts";
import "./document.css";

export type Band = "header" | "content" | "footer";

const PAPER = { A4: [210, 297], Letter: [215.9, 279.4], Legal: [215.9, 355.6] } as const;
const MM_TO_PX = 96 / 25.4;

export function pageSize(page: PageSettings) {
  const [w, h] = PAPER[page.size] ?? PAPER.A4;
  return page.orientation === "landscape" ? { width: h, height: w } : { width: w, height: h };
}

/** Same distance the server leaves above the header / below the footer (documentRender.service.js). */
const bandPad = (margin: number) => Math.min(margin / 2, 10);

const PLACEHOLDERS: Record<Band, string> = {
  header: "Header: logo, company name, address… (repeats on every page)",
  content: "Start typing, or paste from Word…",
  footer: "Footer: contact details, page numbers… (repeats on every page)",
};

function useBandEditor(
  band: Band,
  initial: string,
  editable: boolean,
  onChange: (band: Band, html: string) => void,
  onFocus: (band: Band) => void,
) {
  const changeRef = useRef(onChange);
  const focusRef = useRef(onFocus);
  useEffect(() => {
    changeRef.current = onChange;
    focusRef.current = onFocus;
  });

  const editor = useEditor({
    extensions: documentExtensions({ placeholder: PLACEHOLDERS[band] }),
    content: initial,
    editable,
    immediatelyRender: false,
    editorProps: { attributes: { class: "doc", spellcheck: "true", "aria-label": band === "content" ? "Document" : band } },
    onUpdate: ({ editor: e }) => changeRef.current(band, e.isEmpty ? "" : e.getHTML()),
    onFocus: () => focusRef.current(band),
  });

  useEffect(() => {
    if (editor && editor.isEditable !== editable) editor.setEditable(editable);
  }, [editor, editable]);

  return editor;
}

/** The three editors of a document: header, body and footer. */
export function useDocumentEditors({
  initial,
  editable,
  onChange,
}: {
  initial: Record<Band, string>;
  editable: boolean;
  onChange: (band: Band, html: string) => void;
}) {
  const [active, setActive] = useState<Band>("content");
  const header = useBandEditor("header", initial.header, editable, onChange, setActive);
  const content = useBandEditor("content", initial.content, editable, onChange, setActive);
  const footer = useBandEditor("footer", initial.footer, editable, onChange, setActive);
  const editors: Record<Band, Editor | null> = { header, content, footer };
  return { editors, active, activeEditor: editors[active], setActive };
}

type CanvasProps = {
  editors: Record<Band, Editor | null>;
  active: Band;
  page: PageSettings;
  zoom: number;
};

/** A sheet of paper at real size: header in the top margin, the body, footer in the bottom margin. */
export function DocumentCanvas({ editors, active, page, zoom }: CanvasProps) {
  const { width, height } = pageSize(page);
  const { top, right, bottom, left } = page.margins;
  const bodyHeight = Math.max(20, height - top - bottom);

  const headerRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState({ header: false, footer: false });

  // The PDF draws the header and footer inside the margins: warn when they don't fit.
  useEffect(() => {
    const check = () =>
      setOverflow({
        header: (headerRef.current?.offsetHeight ?? 0) > (top - bandPad(top)) * MM_TO_PX + 2,
        footer: (footerRef.current?.offsetHeight ?? 0) > (bottom - bandPad(bottom)) * MM_TO_PX + 2,
      });
    check();
    const observer = new ResizeObserver(check);
    if (headerRef.current) observer.observe(headerRef.current);
    if (footerRef.current) observer.observe(footerRef.current);
    return () => observer.disconnect();
  }, [top, bottom]);

  const focusEnd = (band: Band) => editors[band]?.chain().focus("end").run();

  return (
    <div className="min-w-0 flex-1 overflow-auto bg-surface-strong/70 px-4 py-8">
      {/* React 19 hoists and dedupes this stylesheet; it loads the editor's web fonts. */}
      <link rel="stylesheet" href={GOOGLE_FONTS_HREF} precedence="default" />
      <div style={{ zoom }} className="mx-auto w-fit">
        <div
          className="relative flex flex-col bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08),0_8px_24px_rgba(0,0,0,0.06)]"
          style={{ width: `${width}mm`, minHeight: `${height}mm`, paddingLeft: `${left}mm`, paddingRight: `${right}mm` }}
        >
          {/* Header, in the top margin */}
          <div
            className={cn("doc-band group flex flex-col", active === "header" && "is-active")}
            style={{ minHeight: `${top}mm`, paddingTop: `${bandPad(top)}mm` }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                e.preventDefault();
                focusEnd("header");
              }
            }}
          >
            <span className="doc-band-label opacity-0 group-hover:opacity-100" style={{ top: 4 }}>
              Header
            </span>
            <div ref={headerRef}>
              <EditorContent editor={editors.header} className="doc-editor" />
            </div>
            {overflow.header && (
              <p className="mt-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800">
                The header is taller than the top margin and will overlap the text in the PDF. Make the top margin
                bigger in Page setup.
              </p>
            )}
          </div>

          {/* Body; faint lines show roughly where each page ends */}
          <div
            className="flex-1 cursor-text"
            style={{
              minHeight: `${bodyHeight}mm`,
              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent calc(${bodyHeight}mm - 1px), #e2e2e2 calc(${bodyHeight}mm - 1px), #e2e2e2 ${bodyHeight}mm)`,
            }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                e.preventDefault();
                focusEnd("content");
              }
            }}
          >
            <EditorContent editor={editors.content} className="doc-editor" />
          </div>

          {/* Footer, in the bottom margin */}
          <div
            className={cn("doc-band group flex flex-col justify-end", active === "footer" && "is-active")}
            style={{ minHeight: `${bottom}mm`, paddingBottom: `${bandPad(bottom)}mm` }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                e.preventDefault();
                focusEnd("footer");
              }
            }}
          >
            <span className="doc-band-label opacity-0 group-hover:opacity-100" style={{ bottom: 4 }}>
              Footer
            </span>
            {overflow.footer && (
              <p className="mb-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800">
                The footer is taller than the bottom margin. Make the bottom margin bigger in Page setup.
              </p>
            )}
            <div ref={footerRef}>
              <EditorContent editor={editors.footer} className="doc-editor" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
