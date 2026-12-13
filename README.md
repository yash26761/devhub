# DEVHUB

**DEVHUB** is a local-first, Apple-inspired developer productivity workspace built with React, TypeScript, and Vite. All data stays in your browser via IndexedDB and `localStorage`—no mandatory cloud accounts, paid APIs, or telemetry.

## Modules (10)

1. **Dashboard** — Live overview across all modules: project/task counts, recent projects, upcoming & overdue tasks, saved snippets, recently updated notes, today's focus & learning progress, and quick shortcuts.
2. **Developer Toolkit** — Browser-native utilities: JSON Formatter/Validator, UUID v4 Generator, Base64 Encoder/Decoder, URL Encoder/Decoder, Unix Timestamp Converter, Regex Tester, and HEX/RGB/HSL Color Converter.
3. **Code Vault** — IndexedDB snippet library with language/category/tag/favorite filters, search, two-step delete confirmation, copy support, and versioned JSON backup.
4. **Command Center** — Read-only CLI reference library (15 built-in commands across Git, npm, Node.js, Python, PowerShell, Linux, and Docker) plus custom commands in IndexedDB and JSON backup.
5. **Project Manager** — Projects and tasks with List & 4-column Kanban views, calculated progress, overdue indicators, cascade deletion, and referentially validated JSON backup.
6. **Focus Workspace** — Timestamp-based Focus/Break timer persisted across navigation and page reloads, duplicate-session protection, focus tasks, daily goals (work sessions only), and session history.
7. **Developer Notes** — Zero-dependency Markdown editor (Edit/Split/Preview, safe HTTP/HTTPS links only), ~500ms debounced autosave with stale-write protection, folders, tags, pinning, favorites, and JSON backup.
8. **Learning Hub** — Learning paths (unlink or cascade delete), courses, lessons, actual study-time logs, consecutive-day streaks, daily learning goals, safe HTTP/HTTPS bookmarks, Developer Notes shortcut, and JSON backup.
9. **AI Workspace** — Built-in and custom prompt library, `{{variable}}` prompt composer, local AI runbook notes, optional metadata-only local provider profile (no API keys or network calls), and JSON backup.
10. **Settings** — Light/Dark theme, default landing module, Comfortable/Compact density, read-only Storage Inspector, Unified Workspace Export & Preflight Restore, safe Preferences Reset, and Privacy summary.

## Local Development

**Prerequisites:** Node.js `20+` (verified on `v24.20.0`) and npm (`11.19.0`).

```bash
npm install
npm run dev
```

Open `http://localhost:5173/` in your browser.

## Verification & Production Build

```bash
# Run all 47 Node unit tests
node --test tests/*.test.ts

# Strict TypeScript check
npx tsc -b

# Lint (oxlint)
npm run lint

# Production build (outputs to dist/)
npm run build
```

## Local-First Storage & Backup

- **IndexedDB:** All 16 module stores reside in a single unified IndexedDB database (`devhub-workspace-v1`) with automatic one-time migration from legacy per-module databases.
- **localStorage:** Stores theme (`devhub-theme`), workspace preferences (`devhub-preferences`), built-in command/prompt favorites, focus timer settings/active timer state, and optional AI provider metadata (`devhub-ai-local-profile`).
- **Atomic Backup & Restore:** Export individual modules or use **Settings → Export Full Backup (JSON)** for a single versioned (`version: 1`) JSON file. Unified restore validates the entire backup before writing and executes inside a single atomic IndexedDB transaction (no partial restores), while never overwriting existing IDs.

## Verification & Browser Acceptance

- **Unit Tests (`48` passed):** Verified pure logic, legacy migration mapping, and single-transaction atomic rollback across 10 test suites (`node --test tests/*.test.ts`).
- **Browser Acceptance (Chromium CDP):** Verified against the extracted production build (`http://localhost:4174/`) with `0` console errors and `0` failed network requests across all 10 modules, Light/Dark themes, IndexedDB persistence after refresh, automatic legacy DB migration into `devhub-workspace-v1`, and Desktop (`1280px`) / Mobile (`375px`) responsive layouts.
