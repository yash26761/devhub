# DEVHUB v1.0.0-Release-Candidate — Release Notes

## Overview

DEVHUB `v1.0.0-Release-Candidate` is a complete, local-first developer productivity workspace featuring 10 integrated modules, strict TypeScript typing, zero runtime third-party UI/state dependencies, and local IndexedDB + `localStorage` persistence.

## Highlights

- **10 Complete Modules:** Dashboard, Developer Toolkit, Code Vault, Command Center, Project Manager, Focus Workspace, Developer Notes, Learning Hub, AI Workspace, and Settings.
- **Unified Backup & Preflight Restore:** Export all module data and preferences into one versioned JSON file, inspect a preflight diff before restoring, and preserve existing IDs without silent overwrites.
- **Zero-Dependency Security:** Custom AST Markdown renderer (no `dangerouslySetInnerHTML`), strict `http:`/`https:` URL validation, no external network calls, and no stored API keys.
- **Static-Hosting Ready:** Built with Vite `base: './'` for portable relative asset loading.

## Verification Summary

- **Automated Unit Tests:** `48` passed, `0` failed, `0` skipped across 10 test suites (`node --test tests/*.test.ts`).
- **TypeScript (`npx tsc -b`):** Passed (`0` errors).
- **Lint (`npm run lint` / `oxlint`):** Passed (`0` errors, `0` warnings).
- **Production Build (`npm run build`):** Passed.
- **Production Browser Acceptance (Chromium CDP):** Passed against extracted production build (`0` console errors, `0` failed network requests, all 10 modules, Light/Dark themes, IndexedDB persistence, legacy DB migration into `devhub-workspace-v1`, and `1280px`/`375px` responsive layouts).

## Architecture Notes

- **Atomic Unified Restore:** Unified restore executes inside a single `IDBTransaction` on `devhub-workspace-v1` (with automatic one-time migration from legacy per-module databases), rolling back all changes if any store write fails.
