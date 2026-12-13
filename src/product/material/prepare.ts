"use client";
import { materialLimits, textLimits } from "@/lib/config/limits";
import type {
  MaterialInput,
  Selection,
  SelectionRequest,
} from "@/lib/material";
import { api } from "../client";
import { extract, type ExtractedFile } from "./extract";

const idOf = (file: number, page: number) => file + 1 + ":" + page;

// Short excerpts let the topic check see every page without sending whole scripts.
function outline(
  topic: string,
  files: ExtractedFile[],
  read: Map<string, string>,
  final: boolean,
): SelectionRequest {
  const count = files.reduce((sum, file) => sum + file.pages.length, 0);
  const length = Math.max(
    120,
    Math.min(
      materialLimits.pageOutline,
      Math.floor(materialLimits.outlineChars / count),
    ),
  );
  return {
    topic,
    final,
    files: files.map((file, i) => ({
      name: file.name.slice(0, 200),
      kind: file.kind,
      pages: file.pages.map((page) => {
        const text = read.get(idOf(i, page.page)) ?? page.text;
        return {
          id: idOf(i, page.page),
          text: text.slice(0, length),
          chars: text.length,
          images: page.images,
          unreadable: !read.has(idOf(i, page.page)) && page.unreadable,
        };
      }),
    })),
  };
}

// Extracts text locally, keeps the pages on the topic and has the server read only the
// pages whose content is in images. The OCR and model keys stay on the server.
export async function prepareMaterial(
  uploads: File[],
  topic: string,
  ocr: boolean,
  progress: (label: string) => void,
): Promise<MaterialInput> {
  progress("Reading your material");
  const files: ExtractedFile[] = [];
  try {
    for (const upload of uploads) files.push(await extract(upload));
    for (const file of files)
      if (!file.pages.length) throw Error(`${file.name} has no content.`);
    const pages = files.reduce((sum, file) => sum + file.pages.length, 0);
    if (pages > materialLimits.pages)
      throw Error(
        `Choose material with up to ${materialLimits.pages} pages in total. Split long scripts into the chapters you need.`,
      );
    progress("Finding the pages on your topic");
    const read = new Map<string, string>();
    let selection = await api<Selection>(
      "material/select",
      outline(topic, files, read, false),
    );
    const targets = ocr
      ? selection.ocr.flatMap((id) => {
          const [file, page] = id.split(":").map(Number);
          const found = files[file - 1]?.pages.find((p) => p.page === page);
          return found?.image ? [{ id, image: found.image }] : [];
        })
      : [];
    if (targets.length) {
      progress(
        `Reading ${targets.length} ${targets.length === 1 ? "page" : "pages"} from images`,
      );
      const batches: { id: string; image: Blob }[][] = [[]];
      for (const target of targets) {
        const image = await target.image().catch(() => null);
        if (!image) continue;
        const batch = batches.at(-1)!;
        const size = batch.reduce((sum, page) => sum + page.image.size, 0);
        if (batch.length && size + image.size > materialLimits.ocrRequestBytes)
          batches.push([{ id: target.id, image }]);
        else batch.push({ id: target.id, image });
      }
      for (const batch of batches.filter((b) => b.length)) {
        const form = new FormData();
        for (const page of batch) form.append("page", page.image, "page.jpg");
        const { texts } = await api<{ texts: string[] }>("material/ocr", form);
        batch.forEach(
          ({ id }, i) => texts[i]?.trim() && read.set(id, texts[i]),
        );
      }
      // Scans, images and figures beside relevant pages are judged again by their text.
      if ([...read.keys()].some((id) => !selection.relevant.includes(id))) {
        progress("Checking the pages read from images");
        selection = await api<Selection>(
          "material/select",
          outline(topic, files, read, true),
        );
      }
    }
    const relevant = new Set(selection.relevant);
    if (!relevant.size)
      throw Error(
        "None of the uploaded pages match this topic. Adjust the topic or choose other files.",
      );
    // The server keeps the first part of the material. Sending more would only use bandwidth.
    let budget = textLimits.material;
    return files.map((file, i) => {
      const kept = file.pages.filter((page) =>
        relevant.has(idOf(i, page.page)),
      );
      const result = kept.map((page) => {
        const ocrText = read.get(idOf(i, page.page));
        const full = ocrText
          ? file.kind === "docx" && page.text
            ? page.text + "\n" + ocrText
            : ocrText
          : page.text;
        const text = full
          .slice(0, Math.min(materialLimits.pageChars, Math.max(0, budget)))
          .trim();
        budget -= text.length;
        return { page: page.page, text, ocr: !!ocrText };
      });
      return {
        name: file.name.slice(0, 200),
        kind: file.kind,
        total: file.pages.length,
        skipped: kept.filter(
          (page) =>
            !read.has(idOf(i, page.page)) &&
            (page.text.length < materialLimits.textlessChars ||
              page.unreadable),
        ).length,
        formulas: file.formulas,
        pages: result.filter((page) => page.text),
      };
    });
  } finally {
    for (const file of files) file.close();
  }
}
