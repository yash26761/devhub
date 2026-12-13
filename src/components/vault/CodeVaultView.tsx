import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { snippetRepository } from '../../repositories/snippetRepository';
import type { CodeSnippet, SnippetDraft } from '../../types/snippet';
import {
  filterSnippets,
  parseAndValidateSnippetBackup,
  serializeSnippetsBackup,
} from '../../utils/snippetHelpers';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import { EmptyState } from '../EmptyState';
import { NavIcon } from '../Icons';
import styles from './CodeVault.module.css';
import { SnippetForm } from './SnippetForm';

type EditorMode = 'view' | 'create' | 'edit';

interface BannerState {
  type: 'success' | 'error';
  text: string;
}

export function CodeVaultView() {
  const [snippets, setSnippets] = useState<CodeSnippet[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<EditorMode>('view');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [banner, setBanner] = useState<BannerState | null>(null);

  const [query, setQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const records = await snippetRepository.getAll();
        if (!cancelled) {
          setSnippets(records);
          if (records.length > 0) {
            const sorted = [...records].sort((a, b) =>
              b.updatedAt.localeCompare(a.updatedAt),
            );
            setSelectedId(sorted[0]?.id ?? null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setBanner({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : 'Failed to load snippets from IndexedDB.',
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

  const availableLanguages = useMemo(() => {
    return Array.from(new Set(snippets.map((s) => s.language))).sort();
  }, [snippets]);

  const availableCategories = useMemo(() => {
    return Array.from(new Set(snippets.map((s) => s.category))).sort();
  }, [snippets]);

  const filteredSnippets = useMemo(
    () =>
      filterSnippets(snippets, {
        query,
        language: languageFilter,
        category: categoryFilter,
        favoritesOnly,
      }),
    [snippets, query, languageFilter, categoryFilter, favoritesOnly],
  );

  const selectedSnippet =
    snippets.find((item) => item.id === selectedId) ?? null;

  const handleSave = async (draft: SnippetDraft) => {
    setIsSaving(true);
    setBanner(null);
    try {
      if (mode === 'edit' && selectedSnippet) {
        const updated = await snippetRepository.update(
          selectedSnippet.id,
          draft,
        );
        setSnippets((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
        setSelectedId(updated.id);
        setMode('view');
        setBanner({ type: 'success', text: 'Snippet updated.' });
      } else {
        const created = await snippetRepository.create(draft);
        setSnippets((prev) => [created, ...prev]);
        setSelectedId(created.id);
        setMode('view');
        setBanner({ type: 'success', text: 'Snippet created.' });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to save snippet.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleFavorite = async (snippet: CodeSnippet) => {
    try {
      const updated = await snippetRepository.update(snippet.id, {
        isFavorite: !snippet.isFavorite,
      });
      setSnippets((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to update favorite status.',
      });
    }
  };

  const handleDeleteConfirmed = async (id: string) => {
    try {
      await snippetRepository.remove(id);
      const nextList = snippets.filter((item) => item.id !== id);
      setSnippets(nextList);
      setPendingDeleteId(null);
      if (selectedId === id) {
        setSelectedId(nextList[0]?.id ?? null);
      }
      setMode('view');
      setBanner({ type: 'success', text: 'Snippet deleted.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to delete snippet.',
      });
    }
  };

  const handleExport = () => {
    if (snippets.length === 0) {
      setBanner({
        type: 'error',
        text: 'No snippets available to export.',
      });
      return;
    }
    const json = serializeSnippetsBackup(snippets);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `devhub-code-vault-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setBanner({
      type: 'success',
      text: `Exported ${snippets.length} snippet${snippets.length === 1 ? '' : 's'} to JSON.`,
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
      const parsed = parseAndValidateSnippetBackup(rawText);
      if (!parsed.ok) {
        setBanner({ type: 'error', text: parsed.error });
        return;
      }

      const summary = await snippetRepository.importMany(parsed.snippets);
      if (summary.added.length > 0) {
        setSnippets((prev) => [...summary.added, ...prev]);
        setSelectedId((prevId) => prevId ?? summary.added[0]?.id ?? null);
      }

      setBanner({
        type: 'success',
        text: `Imported ${summary.added.length} snippet${summary.added.length === 1 ? '' : 's'}; skipped ${summary.skippedCount} existing.`,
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
    <div className={styles.vault}>
      <header className={styles.headerRow}>
        <div>
          <h2 className={styles.heading}>Code Vault</h2>
          <p className={styles.subheading}>
            Local IndexedDB snippet library with search, filters, and JSON
            backup.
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
            disabled={snippets.length === 0}
          >
            Export JSON
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => {
              setPendingDeleteId(null);
              setMode('create');
            }}
          >
            New Snippet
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

      <div className={styles.filterBar} role="search" aria-label="Snippet filters">
        <input
          type="search"
          className={styles.input}
          placeholder="Search title, description, or code..."
          aria-label="Search snippets"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />

        <select
          className={styles.select}
          aria-label="Filter by language"
          value={languageFilter}
          onChange={(event) => setLanguageFilter(event.target.value)}
        >
          <option value="all">All languages</option>
          {availableLanguages.map((lang) => (
            <option key={lang} value={lang}>
              {lang}
            </option>
          ))}
        </select>

        <select
          className={styles.select}
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
        >
          <option value="all">All categories</option>
          {availableCategories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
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
          <p className={styles.subheading}>Loading Code Vault...</p>
        </Card>
      ) : (
        <div className={styles.workspaceGrid}>
          <div className={styles.listPanel}>
            {filteredSnippets.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<NavIcon id="code-vault" size={18} />}
                  title={
                    snippets.length === 0
                      ? 'No snippets saved yet'
                      : 'No matching snippets'
                  }
                  description={
                    snippets.length === 0
                      ? 'Create your first snippet or import a JSON backup to get started.'
                      : 'Try clearing your search query or adjusting the active filters.'
                  }
                />
              </Card>
            ) : (
              filteredSnippets.map((item) => {
                const isActive =
                  mode !== 'create' && item.id === selectedSnippet?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`${styles.snippetItem} ${isActive ? styles.snippetItemActive : ''}`}
                    onClick={() => {
                      setSelectedId(item.id);
                      setMode('view');
                      setPendingDeleteId(null);
                    }}
                  >
                    <div className={styles.snippetTop}>
                      <span className={styles.snippetTitle}>{item.title}</span>
                      {item.isFavorite && (
                        <span aria-label="Favorite" title="Favorite">
                          ★
                        </span>
                      )}
                    </div>
                    <div className={styles.snippetMeta}>
                      <span className={styles.badge}>{item.language}</span>
                      <span className={styles.badge}>{item.category}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div>
            {mode === 'create' ? (
              <SnippetForm
                isSaving={isSaving}
                onSave={handleSave}
                onCancel={() => setMode('view')}
              />
            ) : mode === 'edit' && selectedSnippet ? (
              <SnippetForm
                initial={selectedSnippet}
                isSaving={isSaving}
                onSave={handleSave}
                onCancel={() => setMode('view')}
              />
            ) : selectedSnippet ? (
              <Card>
                <div className={styles.detailHeader}>
                  <div>
                    <h3 className={styles.detailTitle}>
                      {selectedSnippet.title}
                    </h3>
                    {selectedSnippet.description && (
                      <p className={styles.detailDesc}>
                        {selectedSnippet.description}
                      </p>
                    )}
                  </div>

                  <div className={styles.detailActions}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void handleToggleFavorite(selectedSnippet)}
                      aria-pressed={selectedSnippet.isFavorite}
                    >
                      {selectedSnippet.isFavorite ? '★ Favorited' : '☆ Favorite'}
                    </button>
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
                      onClick={() => setPendingDeleteId(selectedSnippet.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {pendingDeleteId === selectedSnippet.id && (
                  <div className={styles.confirmBox} role="alert">
                    <span>
                      Delete &ldquo;{selectedSnippet.title}&rdquo;? This cannot
                      be undone.
                    </span>
                    <div className={styles.detailActions}>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() =>
                          void handleDeleteConfirmed(selectedSnippet.id)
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

                <div className={styles.tagRow}>
                  <span className={styles.badge}>
                    {selectedSnippet.language}
                  </span>
                  <span className={styles.badge}>
                    {selectedSnippet.category}
                  </span>
                  {selectedSnippet.tags.map((tag) => (
                    <span key={tag} className={styles.badge}>
                      #{tag}
                    </span>
                  ))}
                </div>

                <div className={styles.codeWrap}>
                  <div className={styles.codeToolbar}>
                    <span>{selectedSnippet.language}</span>
                    <CopyButton
                      value={selectedSnippet.code}
                      label="Copy code"
                    />
                  </div>
                  <pre className={styles.codePre}>
                    <code>{selectedSnippet.code}</code>
                  </pre>
                </div>

                <div className={styles.snippetMeta}>
                  <span>
                    Updated{' '}
                    {new Date(selectedSnippet.updatedAt).toLocaleString()}
                  </span>
                </div>
              </Card>
            ) : (
              <Card>
                <EmptyState
                  icon={<NavIcon id="code-vault" size={18} />}
                  title="Select or create a snippet"
                  description="Choose a snippet from the list to inspect and copy its code, or create a new snippet."
                  action={
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={() => setMode('create')}
                    >
                      New Snippet
                    </button>
                  }
                />
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
