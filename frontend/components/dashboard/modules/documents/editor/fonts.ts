// Fonts offered in the editor. Web fonts come from Google Fonts here and are embedded by the server
// when it renders the PDF (backend/src/services/documentFonts.service.js has the same list), so
// keep the two in step. The others are system fonts with metric-compatible fallbacks.

export type FontOption = { label: string; value: string };

export const WEB_FONTS = [
  "Inter",
  "Roboto",
  "Open Sans",
  "Lato",
  "Montserrat",
  "Poppins",
  "Merriweather",
  "Playfair Display",
  "Roboto Mono",
];

const SERIF = new Set(["Merriweather", "Playfair Display"]);

export const FONT_OPTIONS: FontOption[] = [
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Courier New", value: "'Courier New', Courier, monospace" },
  ...WEB_FONTS.map((name) => ({
    label: name,
    value: `'${name}', ${name === "Roboto Mono" ? "monospace" : SERIF.has(name) ? "serif" : "sans-serif"}`,
  })),
];

/** Google Fonts stylesheet with every web font, for the editor. */
export const GOOGLE_FONTS_HREF = `https://fonts.googleapis.com/css2?${WEB_FONTS.map(
  (name) => `family=${name.replace(/ /g, "+")}:ital,wght@0,400;0,700;1,400;1,700`,
).join("&")}&display=swap`;

/** The option whose first family matches a font-family value, for showing the current font. */
export function fontLabel(value: string | undefined | null): string {
  if (!value) return "Arial";
  const first = value.split(",")[0].trim().replace(/^['"]|['"]$/g, "");
  return FONT_OPTIONS.find((f) => f.label.toLowerCase() === first.toLowerCase())?.label ?? first;
}

export const FONT_SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];
