const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const pdfjsPkgPath = path.join(root, "node_modules", "pdfjs-dist", "package.json");
const pdfjsWorkerSrc = path.join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.js");

if (!fs.existsSync(pdfjsPkgPath) || !fs.existsSync(pdfjsWorkerSrc)) {
  throw new Error("pdfjs-dist worker not found in node_modules; run npm install first.");
}

const { version } = JSON.parse(fs.readFileSync(pdfjsPkgPath, "utf8"));
if (!version || typeof version !== "string") {
  throw new Error("Unable to resolve pdfjs-dist version from package.json.");
}

const pdfjsPublicRoot = path.join(root, "public", "pdfjs");
const targetDir = path.join(pdfjsPublicRoot, version);
const targetFile = path.join(targetDir, "pdf.worker.min.js");
fs.mkdirSync(targetDir, { recursive: true });

for (const entry of fs.readdirSync(pdfjsPublicRoot, { withFileTypes: true })) {
  if (entry.isDirectory() && entry.name !== version) {
    fs.rmSync(path.join(pdfjsPublicRoot, entry.name), { recursive: true, force: true });
  }
}

const srcBytes = fs.readFileSync(pdfjsWorkerSrc);
const existingBytes = fs.existsSync(targetFile) ? fs.readFileSync(targetFile) : null;
if (!existingBytes || !srcBytes.equals(existingBytes)) {
  fs.writeFileSync(targetFile, srcBytes);
}

const configPath = path.join(root, "src", "lib", "pdfjs-config.ts");
const expectedConfig = `export const PDFJS_VERSION = ${JSON.stringify(version)};\nexport const PDFJS_WORKER_SRC = \`/pdfjs/\${PDFJS_VERSION}/pdf.worker.min.js\`;\n`;
const currentConfig = fs.existsSync(configPath) ? fs.readFileSync(configPath, "utf8") : "";
if (currentConfig !== expectedConfig) {
  fs.writeFileSync(configPath, expectedConfig);
}
