// Serves the Moonshine WebAssembly runtime from this origin. Its worker, threads and
// .wasm resolve relative to the module, which a bundler would break, so the package's
// dist folder is copied verbatim. Runs after npm install and before builds.
import { cp, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const source = path.join(
  root,
  "node_modules/@moonshine-ai/moonshine-wasm/dist",
);
const target = path.join(root, "public/vendor/moonshine-wasm");
const { version } = JSON.parse(
  await readFile(
    path.join(root, "node_modules/@moonshine-ai/moonshine-wasm/package.json"),
    "utf8",
  ),
);
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(source, target, {
  recursive: true,
  filter: (file) => !file.endsWith(".map") && !file.endsWith(".d.ts"),
});
console.log("Moonshine runtime " + version + " copied to public/vendor.");
