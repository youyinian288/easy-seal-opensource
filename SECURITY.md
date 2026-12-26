# Security & Privacy Policy

## 100% Browser-Local Architecture

Easy Seal is built so your stamps, signatures, and PDF documents never leave your device:

- **Zero Server Uploads**: Stamp rendering (`src/lib/seal.ts`), photo background removal (`src/lib/seal-image-import.ts`), and PDF stamping (`src/lib/pdf.ts`, `src/lib/batch-pdf.ts`) execute entirely inside the user's browser.
- **Self-Hosted Assets**: `pdf.worker.min.js`, preview assets, and seal-script font slices are served locally with no external runtime CDN dependencies.
- **Local Storage Only**: Data persists strictly in browser `IndexedDB` (`src/lib/db.ts`) and optional File System Access API local folders (`src/lib/local-folder.ts`).
- **Safe Local MCP Paths**: `mcp/stdio.ts` restricts file reads/writes to `EASY_SEAL_MCP_WORKDIR` (default: current working directory) unless explicitly overridden with `EASY_SEAL_MCP_ALLOW_ANY_PATH=1`.

## Reporting a Vulnerability

If you discover a security or privacy issue, please **do not open a public issue** with exploit details. Report it privately via GitHub [Security Advisories](https://github.com/youyinian288/easy-seal-opensource/security/advisories/new).
