#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const PKG_DIR = path.join(ROOT, "packages", "easy-seal-mcp");
const ENTRY = path.join(PKG_DIR, "src", "cli.ts");
const OUTFILE = path.join(PKG_DIR, "dist", "cli.mjs");

const require = createRequire(import.meta.url);

function loadEsbuild() {
  const candidates = [
    path.join(ROOT, "node_modules", "esbuild"),
    path.resolve(ROOT, "..", "easy-seal", "node_modules", "esbuild"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return require(candidate);
    }
  }
  return require("esbuild");
}

const esbuild = loadEsbuild();

const aliasPlugin = {
  name: "alias-at-src",
  setup(build) {
    build.onResolve({ filter: /^@\// }, (args) => {
      const base = path.join(ROOT, "src", args.path.slice(2));
      for (const candidate of [
        base,
        `${base}.ts`,
        `${base}.tsx`,
        path.join(base, "index.ts"),
      ]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { path: candidate };
        }
      }
      return null;
    });
  },
};

fs.mkdirSync(path.dirname(OUTFILE), { recursive: true });

await esbuild.build({
  entryPoints: [ENTRY],
  outfile: OUTFILE,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node18",
  minify: false,
  sourcemap: false,
  banner: {
    js: "#!/usr/bin/env node",
  },
  external: [
    "@modelcontextprotocol/sdk",
    "@modelcontextprotocol/sdk/*",
    "pdf-lib",
    "zod",
    "canvas",
  ],
  plugins: [aliasPlugin],
});

fs.chmodSync(OUTFILE, 0o755);
fs.copyFileSync(path.join(ROOT, "LICENSE"), path.join(PKG_DIR, "LICENSE"));

const sizeKb = (fs.statSync(OUTFILE).size / 1024).toFixed(1);
console.log(`[build-mcp-package] Built ${path.relative(ROOT, OUTFILE)} (${sizeKb} KiB)`);
