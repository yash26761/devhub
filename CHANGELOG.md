# Changelog

All notable changes to **DEVHUB** are documented in this file.

## [1.0.0-rc.1] — 2026-12-13

### Added
- **Phase 1 (Design Foundation):** Apple-inspired light/dark design system, responsive sidebar + mobile drawer, top bar navigation filter, and Dashboard shell.
- **Phase 2A (Developer Toolkit):** 7 browser-native tools (JSON Formatter/Validator, UUID v4 Generator, Base64, URL Encoder/Decoder, Unix Timestamp Converter, Regex Tester, HEX/RGB/HSL Color Converter).
- **Phase 2B (Code Vault):** IndexedDB snippet repository (`IndexedDbStore`), CRUD, search/filters, favorites, and versioned JSON backup.
- **Phase 2C (Command Center):** 15 built-in CLI commands across 7 categories + custom IndexedDB commands, search/filters, and JSON backup.
- **Phase 2D (Project Manager):** Projects and tasks in separate IndexedDB stores, cascade deletion, List & Kanban views, progress calculation, overdue detection, and referentially validated JSON backup.
- **Phase 2E / 3C / 4C / 5C (Live Dashboard Integration):** Real-time local aggregation across Project Manager, Code Vault, Command Center, Focus Workspace, Developer Notes, and Learning Hub with error isolation.
- **Phase 3B (Focus Workspace):** Timestamp-based Focus/Break timer with refresh persistence, duplicate-session prevention, focus tasks, daily goals, and session history.
- **Phase 4B (Developer Notes):** Zero-dependency safe Markdown parser/previewer (Edit/Split/Preview), ~500ms debounced autosave with stale-write protection, folders, tags, pinning, favorites, and JSON backup.
- **Phase 5B (Learning Hub):** Learning paths (unlink or cascade delete), courses, lessons, actual study logs, consecutive-day streaks, daily goals, safe HTTP/HTTPS bookmarks, Developer Notes shortcut, and JSON backup.
- **Phase 6B (AI Workspace):** Built-in & custom prompt library, `{{variable}}` prompt composer, local AI runbook notes, optional metadata-only provider profile, and JSON backup.
- **Phase 6C (Settings):** Appearance & density preferences, read-only Storage Inspector, Unified Workspace Export & Preflight Restore, two-step Preferences Reset, and Privacy summary.
- **Phase 7B / 7D (Packaging & Atomic Unified DB):** Configured relative `base: './'` in `vite.config.ts`, consolidated IndexedDB stores into `devhub-workspace-v1` with safe one-time legacy migration and single-transaction atomic restore, added release documentation, and packaged `DEVHUB-v1.0.0-Release.zip`.
