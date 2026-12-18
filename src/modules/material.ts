import { z } from "zod";
import { Problem } from "@/lib/contracts";
import { structured } from "@/lib/ai/models";
import { recognize } from "@/lib/ai/ocr";
import { prompts } from "@/lib/ai/prompts";
import { config } from "@/lib/config/server";
import { materialLimits } from "@/lib/config/limits";
import {
  selectionRequest,
  type OutlinePage,
  type Selection,
  type SelectionRequest,
} from "@/lib/material";

const choice = z.object({
  relevant: z.array(z.string().max(16)).max(materialLimits.pages),
  visual: z.array(z.string().max(16)).max(materialLimits.pages),
});
type Choice = z.infer<typeof choice>;

const textless = (page: OutlinePage) =>
  page.chars < materialLimits.textlessChars;

// Without a model, keep pages that mention the topic. Word stems cover simple inflections.
export function lexicalChoice(request: SelectionRequest): Choice {
  const longStems = [
    ...new Set(request.topic.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)),
  ].map((word) => word.slice(0, 5));
  const shortTerms = longStems.length
    ? []
    : [...new Set(request.topic.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu))];
  const stems = longStems.length ? longStems : shortTerms;
  const pages = request.files.flatMap((file) => file.pages);
  const hits = pages.filter((page) =>
    stems.some((stem) => page.text.toLowerCase().includes(stem)),
  );
  return {
    relevant: (hits.length ? hits : pages.filter((p) => !textless(p))).map(
      (p) => p.id,
    ),
    visual: [],
  };
}

// Turns the topic check into pages to keep and pages to read visually. Relevant pages
// that lack text come first. Textless pages next to relevant ones, standalone images and
// fully scanned files follow, so the second pass can judge them by their OCR text.
export function decide(
  request: SelectionRequest,
  answer: Choice,
  ocr: boolean,
): Selection {
  const pages = request.files.flatMap((file) => file.pages);
  const ids = new Set(pages.map((page) => page.id));
  const relevant = new Set(answer.relevant.filter((id) => ids.has(id)));
  const ordered = pages.filter((p) => relevant.has(p.id)).map((p) => p.id);
  if (request.final || !ocr) return { relevant: ordered, ocr: [] };
  const visual = new Set(answer.visual.filter((id) => relevant.has(id)));
  for (const page of pages)
    if (relevant.has(page.id) && (textless(page) || page.unreadable))
      visual.add(page.id);
  for (const file of request.files) {
    const scanned = file.pages.every(textless);
    file.pages.forEach((page, i) => {
      const near = [file.pages[i - 1], file.pages[i + 1]].some(
        (other) => other && relevant.has(other.id),
      );
      if (
        textless(page) &&
        (near || scanned || file.kind === "image") &&
        !relevant.has(page.id)
      )
        visual.add(page.id);
    });
  }
  return {
    relevant: ordered,
    ocr: [...visual].slice(0, materialLimits.ocrPages),
  };
}

export async function selectMaterial(body: unknown): Promise<Selection> {
  const request = selectionRequest.parse(body);
  request.files.forEach((file, i) => {
    const seen = new Set<string>();
    for (const page of file.pages) {
      if (!page.id.startsWith(i + 1 + ":"))
        throw new Problem("Check your input. Page ids don't match their file.");
      if (seen.has(page.id))
        throw new Problem("Check your input. Duplicate page ids in file.");
      seen.add(page.id);
    }
  });
  if (
    request.files.reduce((sum, file) => sum + file.pages.length, 0) >
    materialLimits.pages
  )
    throw new Problem(
      `Choose material with up to ${materialLimits.pages} pages in total.`,
    );
  // Bound what the model reads, however the excerpts were cut in the browser.
  let budget = materialLimits.outlineChars;
  const files = request.files.map((file) => ({
    file: file.name,
    kind: file.kind,
    pages: file.pages.map((page) => {
      const excerpt = page.text.slice(0, Math.max(0, budget));
      budget -= excerpt.length;
      return { ...page, text: excerpt };
    }),
  }));
  const answer = await structured(
    choice,
    prompts.material,
    { topic: request.topic, files },
    () => lexicalChoice(request),
    "fast",
    { activity: "material" },
  );
  return decide(request, answer, config.ocr);
}

const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function imageType(bytes: Uint8Array) {
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...bytes.subarray(from, to));
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  )
    return "image/jpeg";
  if (
    bytes.length >= pngSignature.length &&
    pngSignature.every((b, i) => bytes[i] === b)
  )
    return "image/png";
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP")
    return "image/webp";
  return null;
}

// Reads page images with PaddleOCR-VL. Results keep the order of the request.
export async function readPages(form: FormData) {
  if (!config.ocr) throw new Problem("Page reading isn't configured.", 503);
  const files = form.getAll("page");
  if (!files.length || files.length > materialLimits.ocrPages)
    throw new Problem(`Send 1 to ${materialLimits.ocrPages} page images.`);
  if (
    files.reduce((sum, f) => sum + (f instanceof File ? f.size : 0), 0) >
    materialLimits.ocrRequestBytes
  )
    throw new Problem("Send fewer page images per request.");
  const images = await Promise.all(
    files.map(async (file) => {
      if (!(file instanceof File) || file.size > materialLimits.ocrImageBytes)
        throw new Problem("Send each page as an image up to 2 MB.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = imageType(bytes);
      if (!type) throw new Problem("Send pages as JPEG, PNG or WebP.");
      return { bytes, type };
    }),
  );
  const signal = AbortSignal.timeout(120_000);
  const texts: string[] = Array(images.length).fill("");
  let next = 0;
  // A few parallel requests keep the total within the route's time limit.
  await Promise.all(
    Array.from({ length: Math.min(3, images.length) }, async () => {
      while (next < images.length) {
        const i = next++;
        texts[i] = await recognize(images[i].bytes, images[i].type, signal);
      }
    }),
  );
  return { texts };
}
