import type { PageSettings, PaperSize } from "@/types/documents";

import { FONT_OPTIONS } from "./fonts";

// Imports an existing Word (.docx) file into the editor.
//
// docx-preview lays the file out in a hidden part of the page with its own stylesheet; we then walk
// the result and read the computed styles back into plain, editor-friendly HTML: paragraphs with
// their alignment, runs as <span style="font-family / font-size / color / background-color"> inside
// <strong>/<em>/<u>/<s>, real lists, tables with cell shading, column widths and borderless cells,
// embedded images, page breaks, and the first header and footer. Floating shapes, text boxes,
// columns and similar advanced layout come through as plain content.

export type ImportedDocx = {
  title: string;
  content: string;
  header: string;
  footer: string;
  page: PageSettings;
};

const CLASS = "zdocx";
const PX_TO_MM = 25.4 / 96;
const MAX_BYTES = 15 * 1024 * 1024;

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

/** "rgb(12, 34, 56)" → "#0c2238"; transparent → null. */
function hex(color: string): string | null {
  const m = /rgba?\(([^)]+)\)/.exec(color);
  if (!m) return null;
  const [r, g, b, a = "1"] = m[1].split(",").map((p) => p.trim());
  if (Number(a) === 0) return null;
  return `#${[r, g, b].map((n) => Math.round(Number(n)).toString(16).padStart(2, "0")).join("")}`;
}

/** A Word font name → a font-family value with sensible fallbacks. */
function fontFamily(css: string): string | null {
  const first = css.split(",")[0]?.trim().replace(/^['"]|['"]$/g, "");
  if (!first) return null;
  const known = FONT_OPTIONS.find((f) => f.label.toLowerCase() === first.toLowerCase());
  if (known) return known.value;
  if (!/^[\w\s-]+$/.test(first)) return null;
  const mono = /courier|consol|mono/i.test(first);
  const serif = !mono && /times|cambria|georgia|garamond|book|minion|palatino|serif/i.test(first) && !/sans/i.test(first);
  return `'${first}', ${mono ? "'Courier New', monospace" : serif ? "'Times New Roman', serif" : "Arial, sans-serif"}`;
}

const pt = (px: string) => `${Math.round(parseFloat(px) * 0.75 * 2) / 2}pt`;

// ---------- Inline content ----------

function run(text: string, el: Element): string {
  if (!text) return "";
  const cs = getComputedStyle(el);
  const styles: string[] = [];
  const family = fontFamily(cs.fontFamily);
  if (family) styles.push(`font-family: ${family}`);
  if (cs.fontSize) styles.push(`font-size: ${pt(cs.fontSize)}`);
  const color = hex(cs.color);
  if (color && color !== "#000000") styles.push(`color: ${color}`);
  const bg = hex(cs.backgroundColor);
  if (bg && bg !== "#ffffff") styles.push(`background-color: ${bg}`);

  // Keep runs of spaces (Word layouts lean on them).
  let html = esc(text).replace(/\t/g, "\u00a0\u00a0\u00a0\u00a0").replace(/ {2}/g, " \u00a0");
  if (styles.length) html = `<span style="${esc(styles.join("; "))}">${html}</span>`;
  const deco = cs.textDecorationLine || cs.textDecoration;
  if (deco.includes("line-through")) html = `<s>${html}</s>`;
  if (deco.includes("underline")) html = `<u>${html}</u>`;
  if (cs.fontStyle === "italic") html = `<em>${html}</em>`;
  if (Number(cs.fontWeight) >= 600 || cs.fontWeight === "bold") html = `<strong>${html}</strong>`;
  return html;
}

function image(img: HTMLImageElement): string {
  const src = img.getAttribute("src") ?? "";
  if (!src.startsWith("data:image/")) return "";
  const width = Math.round(img.getBoundingClientRect().width || img.naturalWidth);
  return `<img src="${esc(src)}"${width ? ` width="${width}"` : ""} alt="${esc(img.alt ?? "")}">`;
}

function inline(node: Node): string {
  let out = "";
  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      if (child.parentElement) out += run(child.textContent ?? "", child.parentElement);
      continue;
    }
    if (!(child instanceof HTMLElement)) continue;
    const tag = child.tagName;
    if (tag === "BR") out += "<br>";
    else if (tag === "IMG") out += image(child as HTMLImageElement);
    else if (tag === "A") {
      const href = child.getAttribute("href") ?? "";
      const body = inline(child);
      out += /^(https?:|mailto:|tel:)/i.test(href) ? `<a href="${esc(href)}">${body}</a>` : body;
    } else if (child.className.includes?.("tab-stop")) out += "\u00a0\u00a0\u00a0\u00a0";
    else if (tag !== "STYLE" && tag !== "SCRIPT" && tag !== "svg") out += inline(child);
  }
  return out;
}

// ---------- Blocks ----------

type ListItem = { level: number; ordered: boolean; html: string };

const NUM_CLASS = new RegExp(`${CLASS}-num-[\\w-]+?-(\\d+)(\\s|$)`);

function listInfo(p: Element): { level: number; ordered: boolean } | null {
  const m = NUM_CLASS.exec(p.className);
  if (!m) return null;
  const before = getComputedStyle(p, "::before").content;
  const listType = getComputedStyle(p).listStyleType;
  const ordered = before.includes("counter(") || /decimal|roman|alpha|latin/.test(listType);
  return { level: Number(m[1]), ordered };
}

function paragraph(p: Element): string {
  const align = getComputedStyle(p).textAlign;
  const style = ["center", "right", "justify"].includes(align) ? ` style="text-align: ${align}"` : "";
  return `<p${style}>${inline(p)}</p>`;
}

function buildList(items: ListItem[], start: number, level: number): { html: string; next: number } {
  const tag = items[start].ordered ? "ol" : "ul";
  let html = `<${tag}>`;
  let i = start;
  while (i < items.length && items[i].level >= level) {
    if (items[i].level === level) {
      let li = `<li><p>${items[i].html}</p>`;
      i++;
      if (i < items.length && items[i].level > level) {
        const sub = buildList(items, i, items[i].level);
        li += sub.html;
        i = sub.next;
      }
      html += `${li}</li>`;
    } else {
      const sub = buildList(items, i, items[i].level);
      html += `<li>${sub.html}</li>`;
      i = sub.next;
    }
  }
  return { html: `${html}</${tag}>`, next: i };
}

function cellBorderless(cs: CSSStyleDeclaration): boolean {
  return (["Top", "Right", "Bottom", "Left"] as const).every(
    (side) => cs[`border${side}Style`] === "none" || parseFloat(cs[`border${side}Width`]) === 0,
  );
}

function table(t: HTMLTableElement): string {
  let html = "<table><tbody>";
  for (const row of t.rows) {
    html += "<tr>";
    for (const cell of row.cells) {
      const cs = getComputedStyle(cell);
      const tag = cell.tagName === "TH" ? "th" : "td";
      const attrs: string[] = [];
      if (cell.colSpan > 1) attrs.push(`colspan="${cell.colSpan}"`);
      if (cell.rowSpan > 1) attrs.push(`rowspan="${cell.rowSpan}"`);
      const width = Math.round(cell.getBoundingClientRect().width / cell.colSpan);
      if (width > 0) attrs.push(`colwidth="${Array(cell.colSpan).fill(width).join(",")}"`);
      const styles: string[] = [];
      const bg = hex(cs.backgroundColor);
      if (bg && bg !== "#ffffff") styles.push(`background-color: ${bg}`);
      if (cellBorderless(cs)) styles.push("border: none");
      if (styles.length) attrs.push(`style="${styles.join("; ")}"`);
      html += `<${tag}${attrs.length ? ` ${attrs.join(" ")}` : ""}>${blocks(cell) || "<p></p>"}</${tag}>`;
    }
    html += "</tr>";
  }
  return `${html}</tbody></table>`;
}

function blocks(container: Element): string {
  const out: string[] = [];
  let list: ListItem[] = [];
  const flushList = () => {
    if (!list.length) return;
    let i = 0;
    while (i < list.length) {
      const built = buildList(list, i, list[i].level);
      out.push(built.html);
      i = built.next;
    }
    list = [];
  };

  for (const el of container.children) {
    const tag = el.tagName;
    if (tag === "P" || /^H[1-6]$/.test(tag)) {
      const info = listInfo(el);
      if (info) {
        list.push({ ...info, html: inline(el) });
        continue;
      }
      flushList();
      out.push(paragraph(el));
    } else {
      flushList();
      if (tag === "TABLE") out.push(table(el as HTMLTableElement));
      else if (tag === "IMG") out.push(`<p>${image(el as HTMLImageElement)}</p>`);
      else if (tag === "UL" || tag === "OL") out.push(el.outerHTML);
      else if (tag !== "STYLE" && tag !== "SCRIPT") out.push(blocks(el));
    }
  }
  flushList();
  return out.join("");
}

// ---------- Page ----------

const PAPERS: { size: PaperSize; width: number; height: number }[] = [
  { size: "A4", width: 210, height: 297 },
  { size: "Letter", width: 215.9, height: 279.4 },
  { size: "Legal", width: 215.9, height: 355.6 },
];

function pageOf(section: HTMLElement): PageSettings {
  const cs = getComputedStyle(section);
  const width = section.getBoundingClientRect().width * PX_TO_MM;
  const height = (parseFloat(cs.minHeight) || 0) * PX_TO_MM;
  const landscape = height > 0 ? width > height : width > 250;
  const [short, long] = landscape ? [height, width] : [width, height];
  const paper =
    PAPERS.find((p) => Math.abs(p.width - short) < 3 && (!long || Math.abs(p.height - long) < 3)) ??
    PAPERS.find((p) => Math.abs(p.width - short) < 3) ??
    PAPERS[0];
  const mm = (v: string) => Math.min(80, Math.max(0, Math.round(parseFloat(v) * PX_TO_MM)));
  return {
    size: paper.size,
    orientation: landscape ? "landscape" : "portrait",
    margins: { top: mm(cs.paddingTop), right: mm(cs.paddingRight), bottom: mm(cs.paddingBottom), left: mm(cs.paddingLeft) },
  };
}

export async function importDocx(file: File): Promise<ImportedDocx> {
  if (!/\.docx$/i.test(file.name)) throw new Error("Choose a Word document (.docx). Older .doc files: open them in Word and save as .docx first.");
  if (file.size > MAX_BYTES) throw new Error("This file is larger than 15 MB. Make its images smaller in Word and try again.");

  const { renderAsync } = await import("docx-preview");
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;";
  document.body.append(host);
  try {
    await renderAsync(await file.arrayBuffer(), host, host, {
      className: CLASS,
      inWrapper: false,
      ignoreWidth: false,
      ignoreHeight: false,
      ignoreFonts: false,
      breakPages: true,
      ignoreLastRenderedPageBreak: true,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: false,
      renderEndnotes: false,
      renderComments: false,
      renderChanges: false,
      useBase64URL: true,
    });

    const sections = [...host.querySelectorAll<HTMLElement>(`section.${CLASS}`)];
    if (!sections.length) throw new Error("This file has no pages we could read.");

    const content = sections
      .map((section) => [...section.querySelectorAll(":scope > article")].map(blocks).join(""))
      .join('<div data-type="page-break"></div>');
    const header = sections[0].querySelector(":scope > header");
    const footer = sections[0].querySelector(":scope > footer");

    return {
      title: file.name.replace(/\.docx$/i, "").trim() || "Imported document",
      content: content || "<p></p>",
      header: header ? blocks(header) : "",
      footer: footer ? blocks(footer) : "",
      page: pageOf(sections[0]),
    };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("This file")) throw err;
    throw new Error("This Word file couldn't be read. Check that it opens in Word, then try again.");
  } finally {
    host.remove();
  }
}
