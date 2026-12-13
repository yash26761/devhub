import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  BUILTIN_COMMANDS,
  COMMAND_CATEGORIES,
} from '../../data/builtinCommands';
import { commandRepository } from '../../repositories/commandRepository';
import type {
  CommandDraft,
  CustomCommand,
  DisplayCommand,
} from '../../types/command';
import {
  filterCommands,
  parseAndValidateCommandBackup,
  serializeCommandsBackup,
} from '../../utils/commandHelpers';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import { EmptyState } from '../EmptyState';
import { NavIcon } from '../Icons';
import styles from './CommandCenter.module.css';
import { CommandForm } from './CommandForm';

type EditorMode = 'view' | 'create' | 'edit';
type SourceFilter = 'all' | 'builtin' | 'custom';

interface BannerState {
  type: 'success' | 'error';
  text: string;
}

const BUILTIN_FAV_STORAGE_KEY = 'devhub-builtin-command-favorites';

function loadBuiltinFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(BUILTIN_FAV_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string');
    }
  } catch {
    // Ignore storage read errors.
  }
  return [];
}

export function CommandCenterView() {
  const [customCommands, setCustomCommands] = useState<CustomCommand[]>([]);
  const [builtinFavoriteIds, setBuiltinFavoriteIds] = useState<string[]>(
    loadBuiltinFavorites,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(
    BUILTIN_COMMANDS[0]?.id ?? null,
  );
  const [mode, setMode] = useState<EditorMode>('view');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [banner, setBanner] = useState<BannerState | null>(null);

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const records = await commandRepository.getAll();
        if (!cancelled) {
          setCustomCommands(records);
        }
      } catch (err) {
        if (!cancelled) {
          setBanner({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : 'Failed to load custom commands from IndexedDB.',
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        BUILTIN_FAV_STORAGE_KEY,
        JSON.stringify(builtinFavoriteIds),
      );
    } catch {
      // Ignore storage write errors.
    }
  }, [builtinFavoriteIds]);

  const allCommands = useMemo<DisplayCommand[]>(() => {
    const builtinSet = new Set(builtinFavoriteIds);
    const builtins: DisplayCommand[] = BUILTIN_COMMANDS.map((cmd) => ({
      ...cmd,
      isFavorite: builtinSet.has(cmd.id),
    }));
    return [...customCommands, ...builtins];
  }, [customCommands, builtinFavoriteIds]);

  const filteredCommands = useMemo(
    () =>
      filterCommands(allCommands, {
        query,
        category: categoryFilter,
        favoritesOnly,
        sourceFilter,
      }),
    [allCommands, query, categoryFilter, favoritesOnly, sourceFilter],
  );

  const selectedCommand =
    allCommands.find((item) => item.id === selectedId) ?? null;

  const selectedCustomCommand =
    selectedCommand?.source === 'custom'
      ? (customCommands.find((item) => item.id === selectedCommand.id) ?? null)
      : null;

  const handleSave = async (draft: CommandDraft) => {
    setIsSaving(true);
    setBanner(null);
    try {
      if (mode === 'edit' && selectedCustomCommand) {
        const updated = await commandRepository.update(
          selectedCustomCommand.id,
          draft,
        );
        setCustomCommands((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
        setSelectedId(updated.id);
        setMode('view');
        setBanner({ type: 'success', text: 'Custom command updated.' });
      } else {
        const created = await commandRepository.create(draft);
        setCustomCommands((prev) => [created, ...prev]);
        setSelectedId(created.id);
        setMode('view');
        setBanner({ type: 'success', text: 'Custom command added.' });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save command.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleFavorite = async (command: DisplayCommand) => {
    if (command.source === 'builtin') {
      setBuiltinFavoriteIds((prev) =>
        prev.includes(command.id)
          ? prev.filter((id) => id !== command.id)
          : [...prev, command.id],
      );
      return;
    }

    try {
      const updated = await commandRepository.update(command.id, {
        isFavorite: !command.isFavorite,
      });
      setCustomCommands((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to update favorite state.',
      });
    }
  };

  const handleDeleteConfirmed = async (id: string) => {
    try {
      await commandRepository.remove(id);
      const nextCustom = customCommands.filter((item) => item.id !== id);
      setCustomCommands(nextCustom);
      setPendingDeleteId(null);
      if (selectedId === id) {
        setSelectedId(nextCustom[0]?.id ?? BUILTIN_COMMANDS[0]?.id ?? null);
      }
      setMode('view');
      setBanner({ type: 'success', text: 'Custom command deleted.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete command.',
      });
    }
  };

  const handleExport = () => {
    if (customCommands.length === 0) {
      setBanner({
        type: 'error',
        text: 'No custom commands available to export.',
      });
      return;
    }
    const json = serializeCommandsBackup(customCommands);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `devhub-commands-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setBanner({
      type: 'success',
      text: `Exported ${customCommands.length} custom command${customCommands.length === 1 ? '' : 's'} to JSON.`,
    });
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    try {
      const rawText = await file.text();
      const parsed = parseAndValidateCommandBackup(rawText);
      if (!parsed.ok) {
        setBanner({ type: 'error', text: parsed.error });
        return;
      }

      const summary = await commandRepository.importMany(parsed.commands);
      if (summary.added.length > 0) {
        setCustomCommands((prev) => [...summary.added, ...prev]);
        setSelectedId(summary.added[0]?.id ?? selectedId);
      }
      setBanner({
        type: 'success',
        text: `Imported ${summary.added.length} command${summary.added.length === 1 ? '' : 's'}; skipped ${summary.skippedCount} duplicate or reserved IDs.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to import backup file.',
      });
    }
  };

  return (
    <div className={styles.center}>
      <header className={styles.headerRow}>
        <div>
          <h2 className={styles.heading}>Command Center</h2>
          <p className={styles.subheading}>
            Reference library for CLI commands and workflows. Read-only
            reference — commands are never executed.
          </p>
        </div>

        <div className={styles.headerActions}>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={handleImportFile}
          />
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => fileInputRef.current?.click()}
          >
            Import JSON
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={handleExport}
            disabled={customCommands.length === 0}
          >
            Export Custom
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => {
              setPendingDeleteId(null);
              setMode('create');
            }}
          >
            Add Command
          </button>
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

      <div className={styles.filterBar} role="search" aria-label="Command filters">
        <input
          type="search"
          className={styles.input}
          placeholder="Search commands, descriptions, or tags..."
          aria-label="Search commands"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />

        <select
          className={styles.select}
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
        >
          <option value="all">All categories</option>
          {COMMAND_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          className={styles.select}
          aria-label="Filter by source"
          value={sourceFilter}
          onChange={(event) =>
            setSourceFilter(event.target.value as SourceFilter)
          }
        >
          <option value="all">Built-in & Custom</option>
          <option value="builtin">Built-in only</option>
          <option value="custom">Custom only</option>
        </select>

        <button
          type="button"
          className={`${styles.favToggle} ${favoritesOnly ? styles.favToggleActive : ''}`}
          aria-pressed={favoritesOnly}
          onClick={() => setFavoritesOnly((prev) => !prev)}
        >
          {favoritesOnly ? '★ Favorites' : '☆ Favorites'}
        </button>
      </div>

      {isLoading ? (
        <Card>
          <p className={styles.subheading}>Loading Command Center...</p>
        </Card>
      ) : (
        <div className={styles.workspaceGrid}>
          <div className={styles.listPanel}>
            {filteredCommands.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<NavIcon id="command-center" size={18} />}
                  title="No matching commands"
                  description="Try clearing your search query or switching category/source filters."
                />
              </Card>
            ) : (
              filteredCommands.map((item) => {
                const isActive =
                  mode !== 'create' && item.id === selectedCommand?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`${styles.commandItem} ${isActive ? styles.commandItemActive : ''}`}
                    onClick={() => {
                      setSelectedId(item.id);
                      setMode('view');
                      setPendingDeleteId(null);
                    }}
                  >
                    <div className={styles.itemTop}>
                      <span className={styles.itemTitle}>{item.name}</span>
                      {item.isFavorite && (
                        <span aria-label="Favorite" title="Favorite">
                          ★
                        </span>
                      )}
                    </div>
                    <div className={styles.itemSyntax}>{item.command}</div>
                    <div className={styles.itemMeta}>
                      <span className={styles.badge}>{item.category}</span>
                      <span
                        className={`${styles.badge} ${item.source === 'builtin' ? styles.badgeBuiltin : ''}`}
                      >
                        {item.source === 'builtin' ? 'Built-in' : 'Custom'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div>
            {mode === 'create' ? (
              <CommandForm
                isSaving={isSaving}
                onSave={handleSave}
                onCancel={() => setMode('view')}
              />
            ) : mode === 'edit' && selectedCustomCommand ? (
              <CommandForm
                initial={selectedCustomCommand}
                isSaving={isSaving}
                onSave={handleSave}
                onCancel={() => setMode('view')}
              />
            ) : selectedCommand ? (
              <Card>
                <div className={styles.detailHeader}>
                  <div>
                    <h3 className={styles.detailTitle}>
                      {selectedCommand.name}
                    </h3>
                    {selectedCommand.description && (
                      <p className={styles.detailDesc}>
                        {selectedCommand.description}
                      </p>
                    )}
                  </div>

                  <div className={styles.detailActions}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void handleToggleFavorite(selectedCommand)}
                      aria-pressed={selectedCommand.isFavorite}
                    >
                      {selectedCommand.isFavorite ? '★ Favorited' : '☆ Favorite'}
                    </button>
                    {selectedCommand.source === 'custom' && (
                      <>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => {
                            setPendingDeleteId(null);
                            setMode('edit');
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          onClick={() => setPendingDeleteId(selectedCommand.id)}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {pendingDeleteId === selectedCommand.id && (
                  <div className={styles.confirmBox} role="alert">
                    <span>
                      Delete custom command &ldquo;{selectedCommand.name}
                      &rdquo;? This cannot be undone.
                    </span>
                    <div className={styles.detailActions}>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() =>
                          void handleDeleteConfirmed(selectedCommand.id)
                        }
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => setPendingDeleteId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className={styles.itemMeta}>
                  <span className={styles.badge}>
                    {selectedCommand.category}
                  </span>
                  <span
                    className={`${styles.badge} ${selectedCommand.source === 'builtin' ? styles.badgeBuiltin : ''}`}
                  >
                    {selectedCommand.source === 'builtin'
                      ? 'Built-in Reference'
                      : 'Custom Command'}
                  </span>
                  {selectedCommand.tags.map((tag) => (
                    <span key={tag} className={styles.badge}>
                      #{tag}
                    </span>
                  ))}
                </div>

                <div className={styles.commandBlock}>
                  <div className={styles.commandToolbar}>
                    <span>Command Syntax</span>
                    <CopyButton
                      value={selectedCommand.command}
                      label="Copy command"
                    />
                  </div>
                  <pre className={styles.commandPre}>
                    <code>{selectedCommand.command}</code>
                  </pre>
                </div>

                {selectedCommand.example && (
                  <div className={styles.commandBlock}>
                    <div className={styles.commandToolbar}>
                      <span>Example</span>
                      <CopyButton
                        value={selectedCommand.example}
                        label="Copy example"
                      />
                    </div>
                    <pre className={styles.commandPre}>
                      <code>{selectedCommand.example}</code>
                    </pre>
                  </div>
                )}

                {selectedCommand.argumentsNote && (
                  <div className={styles.infoBox}>
                    <span className={styles.infoLabel}>Arguments</span>
                    <p className={styles.infoText}>
                      {selectedCommand.argumentsNote}
                    </p>
                  </div>
                )}
              </Card>
            ) : (
              <Card>
                <EmptyState
                  icon={<NavIcon id="command-center" size={18} />}
                  title="Select a command"
                  description="Choose a built-in or custom command to inspect its syntax, arguments, and example."
                />
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
