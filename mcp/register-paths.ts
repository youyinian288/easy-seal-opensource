import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_ROOT = path.resolve(__dirname, "..", "src");

type ResolveFilenameFn = (
  request: string,
  parent: unknown,
  isMain: boolean,
  options?: unknown,
) => string;

const mod = Module as unknown as { _resolveFilename: ResolveFilenameFn };
const origResolveFilename = mod._resolveFilename;

mod._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) {
    const base = path.join(SRC_ROOT, request.slice(2));
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }
  return origResolveFilename.call(this, request, parent, isMain, options);
};
