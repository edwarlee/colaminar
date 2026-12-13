import { strict as assert } from "node:assert";
import test from "node:test";
import { materialLimits } from "@/lib/config/limits";
import {
  assembleMaterial,
  materialInput,
  type SelectionRequest,
} from "@/lib/material";

// Configure only this test process: page reading on, no language model.
process.env.COLAMINAR_MODE = "auto";
delete process.env.NEBIUS_API_KEY;
process.env.OCR_API_URL = "https://ocr.example/v1";
process.env.OCR_MODEL = "PaddlePaddle/PaddleOCR-VL";
process.env.OCR_API_KEY = "server-only";

// Loaded after the environment so the feature flags see it.
const engine = () => import("@/modules/material");
type Request = SelectionRequest;

const page = (id: string, text: string, extra = {}) => ({
  id,
  text,
  chars: text.length,
  images: 0,
  unreadable: false,
  ...extra,
});
const prose = (topic: string) =>
  `${topic} is explained here in enough words to count as a page of text.`;

test("material keeps page labels, the character budget and per-file counts", () => {
  const files = materialInput.parse([
    {
      name: "Script.pdf",
      kind: "pdf",
      total: 40,
      skipped: 1,
      pages: [
        { page: 3, text: "Derivatives\0 measure change.", ocr: false },
        { page: 4, text: "Chain rule from a scan.", ocr: true },
      ],
    },
    {
      name: "Sheet.docx",
      kind: "docx",
      total: 5,
      formulas: 2,
      pages: [{ page: 2, text: "x".repeat(500), ocr: false }],
    },
  ]);
  const { text, summary } = assembleMaterial(files, 160);
  assert.match(text, /\[Script\.pdf · p\. 3\]\nDerivatives measure change\./);
  assert.match(text, /\[Script\.pdf · p\. 4\]\nChain rule/);
  assert.match(text, /\[Sheet\.docx · section 2\]/);
  assert.equal(text.length, 160);
  assert.deepEqual(summary, [
    {
      name: "Script.pdf",
      kind: "pdf",
      total: 40,
      used: 2,
      ocr: 1,
      skipped: 1,
      formulas: 0,
    },
    {
      name: "Sheet.docx",
      kind: "docx",
      total: 5,
      used: 1,
      ocr: 0,
      skipped: 0,
      formulas: 2,
    },
  ]);
});

test("the topic check keeps relevant pages in order and reads only missing content", async () => {
  const { decide } = await engine();
  const request: Request = {
    topic: "Derivatives",
    final: false,
    files: [
      {
        name: "Script.pdf",
        kind: "pdf",
        pages: [
          page("1:1", "Contents"),
          page("1:2", prose("Integrals")),
          page("1:3", prose("Derivatives")),
          page("1:4", "", { images: 1 }),
          page("1:5", prose("Derivative rules"), { unreadable: true }),
          page("1:6", "", { images: 2 }),
        ],
      },
      { name: "Photo.jpg", kind: "image", pages: [page("2:1", "")] },
    ],
  };
  const selection = decide(
    request,
    { relevant: ["1:5", "1:3", "9:9"], visual: ["1:3", "1:2"] },
    true,
  );
  assert.deepEqual(selection.relevant, ["1:3", "1:5"]);
  // Flagged and unreadable relevant pages first, then textless neighbors and photos.
  assert.deepEqual(selection.ocr, ["1:3", "1:5", "1:4", "1:6", "2:1"]);
  assert.deepEqual(
    decide({ ...request, final: true }, { relevant: ["1:3"], visual: [] }, true)
      .ocr,
    [],
  );
  assert.deepEqual(
    decide(request, { relevant: ["1:3"], visual: ["1:3"] }, false).ocr,
    [],
  );
});

test("a scanned script is read up to the page cap so its pages can be judged", async () => {
  const { decide } = await engine();
  const pages = Array.from({ length: 30 }, (_, i) =>
    page("1:" + (i + 1), "", { images: 1 }),
  );
  const selection = decide(
    {
      topic: "Optics",
      final: false,
      files: [{ name: "Scan.pdf", kind: "pdf", pages }],
    },
    { relevant: [], visual: [] },
    true,
  );
  assert.equal(selection.ocr.length, materialLimits.ocrPages);
  assert.equal(selection.ocr[0], "1:1");
});

test("without a model the topic check matches word stems", async () => {
  const { lexicalChoice } = await engine();
  const request: Request = {
    topic: "Ableitungen",
    final: false,
    files: [
      {
        name: "Skript.pdf",
        kind: "pdf",
        pages: [
          page("1:1", prose("Die Ableitung einer Funktion")),
          page("1:2", prose("Integrale")),
        ],
      },
    ],
  };
  assert.deepEqual(lexicalChoice(request).relevant, ["1:1"]);
  assert.deepEqual(
    lexicalChoice({ ...request, topic: "Wahrscheinlichkeit" }).relevant,
    ["1:1", "1:2"],
  );
});

test("page ids must belong to their file", async () => {
  const { selectMaterial } = await engine();
  await assert.rejects(
    selectMaterial({
      topic: "Energy",
      files: [{ name: "a.pdf", kind: "pdf", pages: [page("2:1", "Energy")] }],
    }),
    /Page ids don't match/,
  );
  const selection = await selectMaterial({
    topic: "Energy",
    files: [
      {
        name: "a.pdf",
        kind: "pdf",
        pages: [page("1:1", prose("Energy")), page("1:2", "")],
      },
    ],
  });
  assert.deepEqual(selection, { relevant: ["1:1"], ocr: ["1:2"] });
});

test("OCR sends page images to the configured model and keeps their order", async (t) => {
  const { readPages } = await engine();
  const calls: { url: string; auth: string | null; body: any }[] = [];
  t.mock.method(console, "warn", () => {});
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      calls.push({
        url: String(input),
        auth: new Headers(init.headers).get("authorization"),
        body,
      });
      const image = body.messages[0].content[0].image_url.url as string;
      if (image.startsWith("data:image/png"))
        return new Response("", { status: 400 });
      return Response.json({
        id: "ocr",
        created: 1,
        model: "PaddlePaddle/PaddleOCR-VL",
        object: "chat.completion",
        choices: [
          {
            index: 0,
            finish_reason: "stop",
            message: { role: "assistant", content: " Page text " },
          },
        ],
      });
    },
  );
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
  const form = new FormData();
  form.append("page", new Blob([jpeg]), "a.jpg");
  form.append("page", new Blob([png]), "b.png");
  const { texts } = await readPages(form);
  assert.deepEqual(texts, ["Page text", ""]);
  assert.ok(
    calls.every((c) => c.url === "https://ocr.example/v1/chat/completions"),
  );
  assert.ok(calls.every((c) => c.auth === "Bearer server-only"));
  assert.equal(calls[0].body.model, "PaddlePaddle/PaddleOCR-VL");
  assert.equal(calls[0].body.messages[0].content[1].text, "OCR:");
  assert.match(
    calls[0].body.messages[0].content[0].image_url.url,
    /^data:image\/jpeg;base64,/,
  );

  const text = new FormData();
  text.append("page", new Blob(["<svg/>"]), "page.svg");
  await assert.rejects(readPages(text), /JPEG, PNG or WebP/);
  const fakePng = new FormData();
  fakePng.append("page", new Blob(["XPNGnotapng"]), "fake.png");
  await assert.rejects(readPages(fakePng), /JPEG, PNG or WebP/);
  const many = new FormData();
  for (let i = 0; i <= materialLimits.ocrPages; i++)
    many.append("page", new Blob([jpeg]), "p.jpg");
  await assert.rejects(readPages(many), /Send 1 to/);
  // Two large pages together exceed what Vercel accepts in one request.
  const large = new Uint8Array(1.9 * 1024 * 1024);
  large.set(jpeg);
  const heavy = new FormData();
  heavy.append("page", new Blob([large]), "a.jpg");
  heavy.append("page", new Blob([large]), "b.jpg");
  await assert.rejects(readPages(heavy), /fewer page images/);
});

test("materialInput caps total pages across files and selectMaterial rejects duplicate ids", async () => {
  const pages = Array.from({ length: 301 }, (_, i) => ({
    page: i + 1,
    text: "ok",
    ocr: false,
  }));
  const tooMany = materialInput.safeParse([
    { name: "a.pdf", kind: "pdf", total: 301, pages },
    { name: "b.pdf", kind: "pdf", total: 301, pages },
  ]);
  assert.equal(tooMany.success, false);
  const { selectMaterial } = await engine();
  await assert.rejects(
    selectMaterial({
      topic: "SQL",
      files: [
        {
          name: "a.pdf",
          kind: "pdf",
          pages: [page("1:1", prose("SQL")), page("1:1", prose("SQL"))],
        },
      ],
    }),
    /Duplicate page ids/,
  );
});
