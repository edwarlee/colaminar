import { z } from "zod";
import { materialLimits, textLimits } from "./config/limits";

// Uploaded study material. The browser extracts text and sends only that, plus images
// of pages the server asks it to read visually. A page is a PDF page, a section of a Word
// file or one image. Its id is "file:page", both counted from 1.
export const materialKinds = z.enum(["pdf", "docx", "image"]);
export type MaterialKind = z.infer<typeof materialKinds>;
const pageId = z.string().regex(/^\d{1,2}:\d{1,4}$/);
const fileName = z.string().trim().min(1).max(200);

export const outlinePage = z.object({
  id: pageId,
  // An excerpt for the topic check, not the full page.
  text: z.string().max(materialLimits.pageOutline),
  chars: z.number().int().min(0),
  images: z.number().int().min(0).max(9_999),
  // Glyphs without a text mapping, such as formulas set in symbol fonts.
  unreadable: z.boolean(),
});
export type OutlinePage = z.infer<typeof outlinePage>;

export const selectionRequest = z.object({
  topic: z.string().trim().min(1).max(textLimits.topic),
  files: z
    .array(
      z.object({
        name: fileName,
        kind: materialKinds,
        pages: z.array(outlinePage).min(1).max(materialLimits.pages),
      }),
    )
    .min(1)
    .max(materialLimits.files),
  // After OCR the server only rechecks relevance and asks for no more images.
  final: z.boolean().default(false),
});
export type SelectionRequest = z.infer<typeof selectionRequest>;
// Pages in document order. ocr lists pages to read visually, most important first.
export type Selection = { relevant: string[]; ocr: string[] };

const maxMaterialChars = 2_000_000;

export const materialInput = z
  .array(
    z.object({
      name: fileName,
      kind: materialKinds,
      total: z.number().int().min(1).max(materialLimits.pages),
      // Relevant pages that stayed unreadable, and Word equations the browser dropped.
      skipped: z.number().int().min(0).max(materialLimits.pages).default(0),
      formulas: z.number().int().min(0).max(9_999).default(0),
      pages: z
        .array(
          z.object({
            page: z.number().int().min(1).max(9_999),
            text: z.string().max(materialLimits.pageChars),
            ocr: z.boolean(),
          }),
        )
        .max(materialLimits.pages),
    }),
  )
  .max(materialLimits.files)
  .superRefine((files, ctx) => {
    let totalPages = 0,
      totalChars = 0;
    for (const file of files) {
      totalPages += file.pages.length;
      for (const page of file.pages) totalChars += page.text.length;
    }
    if (totalPages > materialLimits.pages)
      ctx.addIssue({
        code: "custom",
        message: `Choose material with up to ${materialLimits.pages} pages in total.`,
      });
    if (totalChars > maxMaterialChars)
      ctx.addIssue({
        code: "custom",
        message: "Study material text is too large.",
      });
  });
export type MaterialInput = z.input<typeof materialInput>;

// Stored with the room and shown in the lobby. Never includes the text itself.
export type MaterialSummary = {
  name: string;
  kind: MaterialKind;
  total: number;
  used: number;
  ocr: number;
  skipped: number;
  formulas: number;
};

export function pageLabel(kind: MaterialKind, page: number) {
  return kind === "pdf"
    ? "p. " + page
    : kind === "docx"
      ? "section " + page
      : "";
}

// Labels each page so the planner and the excerpt search keep track of the origin.
export function assembleMaterial(
  files: z.output<typeof materialInput>,
  budget: number,
) {
  let text = "";
  const summary: MaterialSummary[] = [];
  for (const file of files) {
    let used = 0,
      ocr = 0;
    for (const page of file.pages) {
      const body = page.text.replaceAll("\0", "").trim();
      if (!body || text.length >= budget) continue;
      const label = [file.name, pageLabel(file.kind, page.page)]
        .filter(Boolean)
        .join(" · ");
      const header = "\n\n[" + label + "]\n";
      if (text.length + header.length >= budget) continue;
      text += (header + body).slice(0, budget - text.length);
      used++;
      if (page.ocr) ocr++;
    }
    summary.push({
      name: file.name,
      kind: file.kind,
      total: file.total,
      used,
      ocr,
      skipped: file.skipped,
      formulas: file.formulas,
    });
  }
  return { text, summary };
}
