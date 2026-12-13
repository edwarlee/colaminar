// Serves browser runtimes from this origin. Cross-origin isolation blocks other origins,
// and their workers, threads and .wasm resolve relative to the module, which a bundler
// would break. Copies the package files verbatim. Runs after npm install and before builds.
import { cp, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const modules = path.join(root, "node_modules");
const vendor = path.join(root, "public/vendor");
const skip = (file) => !file.endsWith(".map") && !file.endsWith(".d.ts");
const version = async (name) =>
  JSON.parse(await readFile(path.join(modules, name, "package.json"), "utf8"))
    .version;

// On-device speech recognition.
const moonshine = path.join(vendor, "moonshine-wasm");
await rm(moonshine, { recursive: true, force: true });
await mkdir(moonshine, { recursive: true });
await cp(path.join(modules, "@moonshine-ai/moonshine-wasm/dist"), moonshine, {
  recursive: true,
  filter: skip,
});
console.log(
  "Moonshine runtime " +
    (await version("@moonshine-ai/moonshine-wasm")) +
    " copied to public/vendor.",
);

// PDF text extraction and page rendering for uploaded study material. Character maps,
// standard fonts, ICC profiles and image decoders load on demand.
const pdfjs = path.join(vendor, "pdfjs");
await rm(pdfjs, { recursive: true, force: true });
await mkdir(pdfjs, { recursive: true });
for (const file of ["build/pdf.min.mjs", "build/pdf.worker.min.mjs"])
  await cp(
    path.join(modules, "pdfjs-dist", file),
    path.join(pdfjs, path.basename(file)),
  );
for (const folder of ["cmaps", "standard_fonts", "iccs", "wasm"])
  await cp(path.join(modules, "pdfjs-dist", folder), path.join(pdfjs, folder), {
    recursive: true,
    filter: skip,
  });
console.log(
  "pdf.js " + (await version("pdfjs-dist")) + " copied to public/vendor.",
);
