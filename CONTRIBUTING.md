# Contributing to Easy Seal

Thank you for your interest in contributing to **Easy Seal**!

## How to Contribute

1. Fork this repository and create a feature branch from `main`.
2. Run `npm install`, make your changes, and verify locally:
   ```bash
   npx tsc --noEmit
   npm test
   npm run build
   ```
3. Keep all seal generation, image extraction, and PDF stamping **100% client-side / offline** — never add external analytics or upload user documents to third-party servers.
4. Open a Pull Request describing your changes clearly.

## License

By contributing to Easy Seal, you agree that your contributions will be licensed under the **MIT License** (see [LICENSE](LICENSE)).
