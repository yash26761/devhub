# DEVHUB User Guide

## Getting Started

1. Serve the `dist/` folder using any static HTTP server (or run `npm run dev` locally).
2. Use the left sidebar (or hamburger menu on mobile/tablet) to switch between all 10 modules.
3. Use the top bar search box to filter sidebar navigation items, and the **Light / Dark** button to switch themes.

## Module Guide

- **Dashboard:** Click any stat card or recent item to jump directly to its module.
- **Developer Toolkit:** Select a tool tab at the top. All processing runs locally in your browser.
- **Code Vault / Command Center / Developer Notes / AI Workspace:**
  - Use **New** / **Add** to create records, **★ Favorite** to star items, and **Copy** buttons to copy text to your clipboard.
  - **Command Center** and **AI Workspace** are reference/composition tools only—commands and prompts are never executed automatically.
  - **Developer Notes** autosaves ~500ms after typing and flushes pending edits when switching notes.
- **Project Manager:** Switch between **Overview**, **Project Details**, and **All Tasks**. Inside task views, toggle between **Task List** and **Kanban Board**.
- **Focus Workspace:** Set Focus/Break durations, optionally link a Focus Task, and click **Start**. Your running countdown persists across navigation and page refreshes. Only completed Focus (`work`) sessions count toward daily goals.
- **Learning Hub:** Create Learning Paths and Courses, add Lessons (`Not Started`, `In Progress`, `Completed`), log actual study minutes under **Daily Progress**, and save HTTP/HTTPS links under **Resource Bookmarks**.

## Backup & Restore

1. Open **Settings → Unified Workspace Backup & Restore**.
2. Click **Export Full Backup (JSON)** to download a single `version: 1` JSON file containing all 7 data modules and your theme/preferences (no secrets or API keys).
3. To restore, click **Restore from Backup (JSON)**, select your `.json` file, review the **Preflight Summary** (`to add` vs. `existing/skipped`), and click **Confirm Restore**. Existing IDs are never overwritten.

## Troubleshooting & Limitations

- If you host `dist/` in a subdirectory, `base: './'` is enabled so all assets load relative to `index.html`.
- Live browser acceptance testing was not automated in this release candidate; if you encounter any browser-specific IndexedDB or layout issues, check DevTools Console and **Settings → Storage Inspector**.
