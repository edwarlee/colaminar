"use client";
import type * as PdfJs from "pdfjs-dist";
import { materialLimits } from "@/lib/config/limits";
import type { MaterialKind } from "@/lib/material";

// Reads uploaded scripts and worksheets in the browser. Only text leaves the device,
// plus images of the few pages the server asks to read visually.
export type ExtractedPage = {
  page: number;
  text: string;
  images: number;
  unreadable: boolean;
  // Renders the page for OCR. Missing when nothing can be shown, such as a Word section.
  image?: () => Promise<Blob>;
};
export type ExtractedFile = {
  name: string;
  kind: MaterialKind;
  pages: ExtractedPage[];
  // Word equations that mammoth drops. They can only be read from a PDF export.
  formulas: number;
  close: () => void;
};

export const acceptedMaterial =
  ".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp";

export function kindOf(file: File): MaterialKind | null {
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    name.endsWith(".docx")
  )
    return "docx";
  if (
    /^image\/(png|jpeg|webp)$/.test(file.type) ||
    /\.(png|jpe?g|webp)$/.test(name)
  )
    return "image";
  return null;
}

const tidy = (text: string) =>
  text
    .replaceAll("\0", "")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
// Symbol fonts without a Unicode map produce replacement or private-use characters.
const unreadable = (text: string) => (text.match(/[�-]/g)?.length ?? 0) >= 4;

// Re-encodes an image within the OCR size cap. Larger pages lose resolution, not content.
async function toJpeg(
  source: CanvasImageSource,
  width: number,
  height: number,
): Promise<Blob> {
  let scale = Math.min(
    1,
    materialLimits.ocrPixels / Math.max(width, height, 1),
  );
  for (let attempt = 0; attempt < 4; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw Error("Could not prepare page image.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", 0.86),
    );
    if (blob && blob.size <= materialLimits.ocrImageBytes) return blob;
    scale *= 0.7;
  }
  throw Error("This page is too large to read.");
}

async function imageBlob(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    return await toJpeg(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

// Copied from the npm package by scripts/vendor.mjs so its worker, fonts and decoders
// load from this origin. Bump both together when upgrading pdfjs-dist.
const pdfRuntime = "/vendor/pdfjs/";
async function pdfjs() {
  const lib = (await import(
    /* webpackIgnore: true */ /* turbopackIgnore: true */ pdfRuntime +
      "pdf.min.mjs"
  )) as typeof PdfJs;
  lib.GlobalWorkerOptions.workerSrc = pdfRuntime + "pdf.worker.min.mjs";
  return lib;
}

async function readPdf(file: File): Promise<ExtractedFile> {
  const lib = await pdfjs();
  const task = lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: pdfRuntime + "cmaps/",
    standardFontDataUrl: pdfRuntime + "standard_fonts/",
    iccUrl: pdfRuntime + "iccs/",
    wasmUrl: pdfRuntime + "wasm/",
    enableXfa: false,
  });
  try {
    const document = await task.promise;
    if (document.numPages > materialLimits.pages)
      throw Error(
        `Choose material with up to ${materialLimits.pages} pages in total. Split long scripts into the chapters you need.`,
      );
    const imageOps = new Set([
      lib.OPS.paintImageXObject,
      lib.OPS.paintInlineImageXObject,
      lib.OPS.paintImageMaskXObject,
      lib.OPS.paintImageXObjectRepeat,
      lib.OPS.paintInlineImageXObjectGroup,
    ]);
    const pages: ExtractedPage[] = [];
    for (let n = 1; n <= document.numPages; n++) {
      const page = await document.getPage(n);
      const content = await page.getTextContent();
      const text = tidy(
        content.items
          .map((item) =>
            "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
          )
          .join(""),
      );
      // Images only matter where text is short. Counting them everywhere would parse every page twice.
      let images = 0;
      if (text.length < 600)
        images = (await page.getOperatorList()).fnArray.filter((op) =>
          imageOps.has(op),
        ).length;
      page.cleanup();
      pages.push({
        page: n,
        text,
        images,
        unreadable: unreadable(text),
        image: async () => {
          const target = await document.getPage(n);
          try {
            const size = target.getViewport({ scale: 1 });
            // Render sharp enough for small print, then scale to the OCR size.
            const viewport = target.getViewport({
              scale: Math.min(
                3,
                (materialLimits.ocrPixels * 1.5) /
                  Math.max(size.width, size.height, 1),
              ),
            });
            const canvas = globalThis.document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(viewport.width));
            canvas.height = Math.max(1, Math.round(viewport.height));
            await target.render({ canvas, viewport }).promise;
            return await toJpeg(canvas, canvas.width, canvas.height);
          } finally {
            target.cleanup();
          }
        },
      });
    }
    return {
      name: file.name,
      kind: "pdf",
      pages,
      formulas: 0,
      close: () => void task.destroy(),
    };
  } catch (error) {
    void task.destroy();
    throw error;
  }
}

// Word files have no pages. Headings and embedded images split them into sections.
async function readDocx(file: File): Promise<ExtractedFile> {
  const mammoth = (await import("mammoth")).default;
  const embedded: Blob[] = [];
  const result = await mammoth.convertToHtml(
    { arrayBuffer: await file.arrayBuffer() },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const bytes = await image.readAsArrayBuffer();
        // Skip icons and formats browsers can't decode, such as EMF.
        if (
          bytes.byteLength < 4_000 ||
          !/^image\/(png|jpeg|gif|webp|bmp)$/.test(image.contentType)
        )
          return { src: "" };
        embedded.push(new Blob([bytes], { type: image.contentType }));
        return { src: "embedded:" + (embedded.length - 1) };
      }),
    },
  );
  // mammoth reports each dropped equation by its Office Math namespace.
  const formulas = result.messages.filter((m) =>
    /2006\/math\}oMath/.test(m.message),
  ).length;
  const body = new DOMParser().parseFromString(result.value, "text/html").body;
  const pages: ExtractedPage[] = [];
  let text = "";
  const flush = () => {
    if (tidy(text))
      pages.push({
        page: pages.length + 1,
        text: tidy(text),
        images: 0,
        unreadable: false,
      });
    text = "";
  };
  for (const element of Array.from(body.children)) {
    if (/^H[1-3]$/.test(element.tagName) || text.length > 4_000) flush();
    for (const row of Array.from(element.querySelectorAll("tr"))) {
      const cells = Array.from(row.querySelectorAll("td, th"));
      for (let c = 0; c < cells.length - 1; c++) cells[c].append(" | ");
      row.append("\n");
    }
    text += (element.textContent ?? "") + "\n";
    const imgs =
      element.tagName === "IMG"
        ? [element]
        : Array.from(element.querySelectorAll("img"));
    for (const img of imgs) {
      const src = img.getAttribute("src") ?? "";
      if (!src.startsWith("embedded:")) continue;
      const rawIndex = src.slice("embedded:".length);
      if (!/^\d+$/.test(rawIndex)) continue;
      const index = Number(rawIndex);
      if (!embedded[index]) continue;
      flush();
      pages.push({
        page: pages.length + 1,
        text: tidy(img.getAttribute("alt") ?? ""),
        images: 1,
        unreadable: false,
        image: () => imageBlob(embedded[index]),
      });
    }
  }
  flush();
  return { name: file.name, kind: "docx", pages, formulas, close: () => {} };
}

function readImage(file: File): ExtractedFile {
  return {
    name: file.name,
    kind: "image",
    pages: [
      {
        page: 1,
        text: "",
        images: 1,
        unreadable: false,
        image: () => imageBlob(file),
      },
    ],
    formulas: 0,
    close: () => {},
  };
}

export async function extract(file: File): Promise<ExtractedFile> {
  const kind = kindOf(file);
  try {
    if (kind === "pdf") return await readPdf(file);
    if (kind === "docx") return await readDocx(file);
    if (kind === "image") return readImage(file);
  } catch (error) {
    const name = (error as Error)?.name;
    if (name === "PasswordException")
      throw Error(`${file.name} is password protected. Unlock it first.`);
    if (
      error instanceof Error &&
      error.message.includes(`up to ${materialLimits.pages} pages`)
    )
      throw error;
    throw Error(`${file.name} couldn't be read. Check that the file opens.`);
  }
  throw Error(`${file.name} isn't a PDF, Word (.docx) or image file.`);
}
