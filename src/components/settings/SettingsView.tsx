import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { NAV_ITEMS } from '../../data/navigation';
import { aiWorkspaceRepository } from '../../repositories/aiWorkspaceRepository';
import { commandRepository } from '../../repositories/commandRepository';
import { focusRepository } from '../../repositories/focusRepository';
import { learningRepository } from '../../repositories/learningRepository';
import { noteRepository } from '../../repositories/noteRepository';
import { projectRepository } from '../../repositories/projectRepository';
import { snippetRepository } from '../../repositories/snippetRepository';
import type { NavItemId, ThemeMode } from '../../types/navigation';
import type {
  BackupModuleSummary,
  DensityMode,
  ModuleRestoreOutcome,
  ModuleStorageCount,
  WorkspacePreferences,
} from '../../types/settings';
import {
  computeBackupPreflight,
  DEFAULT_PREFERENCES,
  executeUnifiedRestore,
  exportUnifiedWorkspaceBackup,
  inspectWorkspaceStorage,
  parseAndValidateUnifiedBackup,
  type AllWorkspaceRepositories,
  type ValidatedUnifiedBackup,
} from '../../utils/workspaceBackup';
import { Card } from '../Card';
import styles from './Settings.module.css';

interface SettingsViewProps {
  theme: ThemeMode;
  onChangeTheme: (next: ThemeMode) => void;
  preferences: WorkspacePreferences;
  onUpdatePreferences: (next: WorkspacePreferences) => void;
}

interface BannerState {
  type: 'success' | 'error';
  text: string;
}

const WORKSPACE_REPOS: AllWorkspaceRepositories = {
  snippets: snippetRepository,
  commands: commandRepository,
  projects: projectRepository,
  focus: focusRepository,
  notes: noteRepository,
  learning: learningRepository,
  ai: aiWorkspaceRepository,
};

export function SettingsView({
  theme,
  onChangeTheme,
  preferences,
  onUpdatePreferences,
}: SettingsViewProps) {
  const [storageCounts, setStorageCounts] = useState<ModuleStorageCount[]>([]);
  const [isInspecting, setIsInspecting] = useState(true);
  const [banner, setBanner] = useState<BannerState | null>(null);

  const [pendingBackup, setPendingBackup] =
    useState<ValidatedUnifiedBackup | null>(null);
  const [preflight, setPreflight] = useState<BackupModuleSummary[] | null>(
    null,
  );
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreOutcomes, setRestoreOutcomes] = useState<
    ModuleRestoreOutcome[] | null
  >(null);
  const [confirmResetPrefs, setConfirmResetPrefs] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshCounts = useCallback(async () => {
    setIsInspecting(true);
    try {
      const counts = await inspectWorkspaceStorage(WORKSPACE_REPOS);
      setStorageCounts(counts);
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to inspect workspace storage.',
      });
    } finally {
      setIsInspecting(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const counts = await inspectWorkspaceStorage(WORKSPACE_REPOS);
        if (!cancelled) {
          setStorageCounts(counts);
        }
      } catch (err) {
        if (!cancelled) {
          setBanner({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : 'Failed to inspect workspace storage.',
          });
        }
      } finally {
        if (!cancelled) {
          setIsInspecting(false);
        }
      }
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleExportAll = async () => {
    setBanner(null);
    try {
      const json = await exportUnifiedWorkspaceBackup(
        WORKSPACE_REPOS,
        theme,
        preferences,
      );
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `devhub-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setBanner({
        type: 'success',
        text: 'Unified workspace backup exported (no secrets included).',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? `Export aborted: ${err.message}`
            : 'Export aborted because a repository was unavailable.',
      });
    }
  };

  const handleSelectRestoreFile = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBanner(null);
    setRestoreOutcomes(null);
    try {
      const parsed = parseAndValidateUnifiedBackup(await file.text());
      if (!parsed.ok) {
        setPendingBackup(null);
        setPreflight(null);
        setBanner({ type: 'error', text: parsed.error });
        return;
      }

      const summary = await computeBackupPreflight(
        parsed.data,
        WORKSPACE_REPOS,
      );
      setPendingBackup(parsed.data);
      setPreflight(summary);
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to read or validate backup file.',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup) return;
    setIsRestoring(true);
    try {
      const result = await executeUnifiedRestore(
        pendingBackup,
        WORKSPACE_REPOS,
      );
      setRestoreOutcomes(result.outcomes);
      setPendingBackup(null);
      setPreflight(null);
      await refreshCounts();
      setBanner({
        type: 'success',
        text: 'Atomic workspace restore completed without overwriting existing IDs.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? `Restore aborted and rolled back (no partial changes applied): ${err.message}`
            : 'Restore aborted and rolled back (no partial changes applied).',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleResetPreferences = () => {
    onChangeTheme('light');
    onUpdatePreferences(DEFAULT_PREFERENCES);
    setConfirmResetPrefs(false);
    setBanner({
      type: 'success',
      text: 'Appearance and workspace preferences reset to defaults.',
    });
  };

  return (
    <div className={styles.settings}>
      <header className={styles.headerRow}>
        <div>
          <h2 className={styles.heading}>Settings</h2>
          <p className={styles.subheading}>
            Appearance preferences, local storage inspection, unified backup,
            and privacy details.
          </p>
        </div>
      </header>

      {banner && (
        <div
          role="status"
          className={
            banner.type === 'success' ? styles.bannerSuccess : styles.bannerError
          }
        >
          <span>{banner.text}</span>
          <button
            type="button"
            className={styles.dismissBtn}
            onClick={() => setBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <Card title="Appearance & Preferences" subtitle="Saved in localStorage">
        <div className={styles.field}>
          <span className={styles.label}>Theme</span>
          <div className={styles.actions}>
            <button
              type="button"
              className={`${styles.secondaryBtn} ${theme === 'light' ? styles.secondaryBtnActive : ''}`}
              aria-pressed={theme === 'light'}
              onClick={() => onChangeTheme('light')}
            >
              Light
            </button>
            <button
              type="button"
              className={`${styles.secondaryBtn} ${theme === 'dark' ? styles.secondaryBtnActive : ''}`}
              aria-pressed={theme === 'dark'}
              onClick={() => onChangeTheme('dark')}
            >
              Dark
            </button>
          </div>
        </div>

        <div className={styles.twoCol}>
          <div className={styles.field}>
            <label htmlFor="pref-default-mod" className={styles.label}>
              Default Landing Module
            </label>
            <select
              id="pref-default-mod"
              className={styles.select}
              value={preferences.defaultModule}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  defaultModule: e.target.value as NavItemId,
                })
              }
            >
              {NAV_ITEMS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="pref-density" className={styles.label}>
              Layout Density
            </label>
            <select
              id="pref-density"
              className={styles.select}
              value={preferences.density}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  density: e.target.value as DensityMode,
                })
              }
            >
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </select>
          </div>
        </div>
      </Card>

      <Card title="Storage Inspector" subtitle="Read-only IndexedDB counts">
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => void refreshCounts()}
            disabled={isInspecting}
          >
            {isInspecting ? 'Inspecting...' : 'Refresh Counts'}
          </button>
        </div>

        {isInspecting && storageCounts.length === 0 ? (
          <p className={styles.subheading}>Inspecting local IndexedDB stores...</p>
        ) : (
          <div className={styles.storageGrid}>
            {storageCounts.map((item) => (
              <div key={item.id} className={styles.storageTile}>
                <span className={styles.label}>{item.label}</span>
                <span className={styles.storageCount}>{item.count}</span>
                {item.error ? (
                  <span className={styles.storageError}>{item.error}</span>
                ) : (
                  <span className={styles.subheading}>{item.detail}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title="Unified Workspace Backup & Restore"
        subtitle="Version 1 JSON · Non-overwriting"
      >
        <div className={styles.actions}>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={handleSelectRestoreFile}
          />
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => void handleExportAll()}
          >
            Export Full Backup (JSON)
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => fileInputRef.current?.click()}
          >
            Restore from Backup (JSON)
          </button>
        </div>

        {preflight && pendingBackup && (
          <div className={styles.preflightBox}>
            <div>
              <strong>Preflight Summary</strong>
              <p className={styles.subheading}>
                Backup exported {new Date(pendingBackup.exportedAt).toLocaleString()}.
                Existing IDs will be skipped. Restore runs inside a single
                atomic IndexedDB transaction on{' '}
                <span className={styles.mono}>devhub-workspace-v1</span>.
              </p>
            </div>

            <div className={styles.list}>
              {preflight.map((row) => (
                <div key={row.module} className={styles.listRow}>
                  <span>{row.module}</span>
                  <span>
                    {row.totalInBackup} in file · {row.willAdd} to add ·{' '}
                    {row.willSkip} existing/skipped
                  </span>
                </div>
              ))}
            </div>

            <div className={styles.actions}>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={isRestoring}
                onClick={() => void handleConfirmRestore()}
              >
                {isRestoring ? 'Restoring...' : 'Confirm Restore'}
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={isRestoring}
                onClick={() => {
                  setPendingBackup(null);
                  setPreflight(null);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {restoreOutcomes && (
          <div className={styles.list}>
            {restoreOutcomes.map((o) => (
              <div key={o.module} className={styles.listRow}>
                <span>{o.module}</span>
                {o.error ? (
                  <span className={styles.storageError}>{o.error}</span>
                ) : (
                  <span>
                    Added {o.added} · Skipped {o.skipped}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title="Reset Preferences"
        subtitle="Does not delete IndexedDB module data"
      >
        {confirmResetPrefs ? (
          <div className={styles.confirmBox} role="alert">
            <span>
              Reset theme, default module, and density preferences to defaults?
            </span>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.dangerBtn}
                onClick={handleResetPreferences}
              >
                Confirm Reset
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setConfirmResetPrefs(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.dangerBtn}
              onClick={() => setConfirmResetPrefs(true)}
            >
              Reset Preferences to Defaults
            </button>
          </div>
        )}
      </Card>

      <Card
        title="Privacy & Local-First Architecture"
        subtitle="Verified storage & network behavior"
      >
        <ul className={styles.privacyList}>
          <li>
            <strong>IndexedDB database:</strong>{' '}
            <span className={styles.mono}>devhub-workspace-v1</span> (unified
            database with 16 module object stores + automatic one-time migration
            from legacy per-module databases).
          </li>
          <li>
            <strong>localStorage keys:</strong>{' '}
            <span className={styles.mono}>
              devhub-theme, devhub-preferences,
              devhub-builtin-command-favorites, devhub-focus-settings,
              devhub-focus-active-timer, devhub-builtin-prompt-favorites,
              devhub-ai-local-profile
            </span>
            .
          </li>
          <li>
            <strong>AI Workspace:</strong> Prompts are composed locally and
            copied to your clipboard for external tools. Local provider profiles
            are configuration metadata only—DEVHUB does not store API keys or
            send automatic AI requests.
          </li>
          <li>
            <strong>No mandatory cloud or paid APIs:</strong> All DEVHUB modules
            operate locally in your browser.
          </li>
        </ul>
      </Card>
    </div>
  );
}
