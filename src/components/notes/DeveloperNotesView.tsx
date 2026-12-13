import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { noteRepository } from '../../repositories/noteRepository';
import type { DeveloperNote, NoteDraft } from '../../types/note';
import {
  COMMON_NOTE_FOLDERS,
  filterNotes,
  NoteAutosaveTracker,
  parseAndValidateNoteBackup,
  serializeNotesBackup,
} from '../../utils/noteHelpers';
import { parseTagsInput } from '../../utils/snippetHelpers';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import { EmptyState } from '../EmptyState';
import { NavIcon } from '../Icons';
import styles from './DeveloperNotes.module.css';
import { MarkdownPreview } from './MarkdownPreview';

type EditorViewMode = 'edit' | 'split' | 'preview';
type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface EditorFields {
  title: string;
  folder: string;
  tagsText: string;
  content: string;
}

interface BannerState {
  type: 'success' | 'error';
  text: string;
}

function fieldsFromNote(note: DeveloperNote): EditorFields {
  return {
    title: note.title,
    folder: note.folder,
    tagsText: note.tags.join(', '),
    content: note.content,
  };
}

export function DeveloperNotesView() {
  const [notes, setNotes] = useState<DeveloperNote[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<EditorViewMode>('split');
  const [fields, setFields] = useState<EditorFields>({
    title: '',
    folder: 'General',
    tagsText: '',
    content: '',
  });
  const [autosaveStatus, setAutosaveStatus] = useState<AutosaveStatus>('idle');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [banner, setBanner] = useState<BannerState | null>(null);

  const [query, setQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const trackerRef = useRef(new NoteAutosaveTracker());
  const debounceTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{ noteId: string; draft: NoteDraft } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const records = await noteRepository.getAll();
        if (!cancelled) {
          setNotes(records);
          const sorted = filterNotes(records, {
            query: '',
            folder: 'all',
            tag: 'all',
            favoritesOnly: false,
          });
          if (sorted[0]) {
            setSelectedId(sorted[0].id);
            setFields(fieldsFromNote(sorted[0]));
          }
        }
      } catch (err) {
        if (!cancelled) {
          setBanner({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : 'Failed to load notes from IndexedDB.',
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

  const persistDraftNow = useCallback(
    async (noteId: string, draft: NoteDraft) => {
      const revision = trackerRef.current.nextRevision(noteId);
      setAutosaveStatus('saving');
      try {
        const updated = await noteRepository.update(noteId, draft);
        setNotes((prev) =>
          prev.map((n) => (n.id === updated.id ? updated : n)),
        );
        if (trackerRef.current.isLatest(noteId, revision)) {
          setAutosaveStatus('saved');
        }
      } catch (err) {
        if (trackerRef.current.isLatest(noteId, revision)) {
          setAutosaveStatus('error');
          setBanner({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : 'Autosave failed. Your unsaved edits remain in the editor.',
          });
        }
      }
    },
    [],
  );

  const flushPendingSave = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (pending) {
      pendingSaveRef.current = null;
      await persistDraftNow(pending.noteId, pending.draft);
    }
  }, [persistDraftNow]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      const pending = pendingSaveRef.current;
      if (pending) {
        pendingSaveRef.current = null;
        void noteRepository.update(pending.noteId, pending.draft);
      }
    };
  }, []);

  const scheduleAutosave = (noteId: string, nextFields: EditorFields) => {
    const draft: NoteDraft = {
      title: nextFields.title,
      folder: nextFields.folder,
      tags: parseTagsInput(nextFields.tagsText),
      content: nextFields.content,
    };

    pendingSaveRef.current = { noteId, draft };
    setAutosaveStatus('saving');

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      const pending = pendingSaveRef.current;
      if (pending && pending.noteId === noteId) {
        pendingSaveRef.current = null;
        void persistDraftNow(pending.noteId, pending.draft);
      }
    }, 500);
  };

  const handleFieldChange = (patch: Partial<EditorFields>) => {
    if (!selectedId) {
      return;
    }
    const nextFields = { ...fields, ...patch };
    setFields(nextFields);
    scheduleAutosave(selectedId, nextFields);
  };

  const handleSelectNote = async (note: DeveloperNote) => {
    if (note.id === selectedId) {
      return;
    }
    await flushPendingSave();
    setSelectedId(note.id);
    setFields(fieldsFromNote(note));
    setAutosaveStatus('idle');
    setPendingDeleteId(null);
  };

  const handleCreateNote = async () => {
    await flushPendingSave();
    setBanner(null);
    try {
      const created = await noteRepository.create({
        title: 'Untitled Note',
        content: '',
        folder: folderFilter !== 'all' ? folderFilter : 'General',
        tags: [],
        isPinned: false,
        isFavorite: false,
      });
      setNotes((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setFields(fieldsFromNote(created));
      setAutosaveStatus('saved');
      setPendingDeleteId(null);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create note.',
      });
    }
  };

  const handleTogglePin = async (note: DeveloperNote) => {
    await flushPendingSave();
    try {
      const updated = await noteRepository.update(note.id, {
        isPinned: !note.isPinned,
      });
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update pin.',
      });
    }
  };

  const handleToggleFavorite = async (note: DeveloperNote) => {
    await flushPendingSave();
    try {
      const updated = await noteRepository.update(note.id, {
        isFavorite: !note.isFavorite,
      });
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to update favorite.',
      });
    }
  };

  const handleDeleteConfirmed = async (noteId: string) => {
    if (pendingSaveRef.current?.noteId === noteId) {
      pendingSaveRef.current = null;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    }

    try {
      await noteRepository.remove(noteId);
      const remaining = notes.filter((n) => n.id !== noteId);
      setNotes(remaining);
      setPendingDeleteId(null);
      if (selectedId === noteId) {
        const nextSorted = filterNotes(remaining, {
          query: '',
          folder: 'all',
          tag: 'all',
          favoritesOnly: false,
        });
        const nextNote = nextSorted[0] ?? null;
        setSelectedId(nextNote?.id ?? null);
        setFields(
          nextNote
            ? fieldsFromNote(nextNote)
            : { title: '', folder: 'General', tagsText: '', content: '' },
        );
        setAutosaveStatus('idle');
      }
      setBanner({ type: 'success', text: 'Note deleted.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete note.',
      });
    }
  };

  const handleExport = async () => {
    await flushPendingSave();
    if (notes.length === 0) {
      setBanner({ type: 'error', text: 'No notes available to export.' });
      return;
    }
    const json = serializeNotesBackup(notes);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `devhub-notes-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setBanner({
      type: 'success',
      text: `Exported ${notes.length} note${notes.length === 1 ? '' : 's'} to JSON.`,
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
      const parsed = parseAndValidateNoteBackup(rawText);
      if (!parsed.ok) {
        setBanner({ type: 'error', text: parsed.error });
        return;
      }

      const summary = await noteRepository.importMany(parsed.notes);
      if (summary.added.length > 0) {
        setNotes((prev) => [...summary.added, ...prev]);
        if (!selectedId && summary.added[0]) {
          setSelectedId(summary.added[0].id);
          setFields(fieldsFromNote(summary.added[0]));
        }
      }

      setBanner({
        type: 'success',
        text: `Imported ${summary.added.length} note${summary.added.length === 1 ? '' : 's'}; skipped ${summary.skippedCount} existing.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to import notes backup.',
      });
    }
  };

  const availableFolders = useMemo(() => {
    const set = new Set<string>(COMMON_NOTE_FOLDERS);
    for (const n of notes) {
      set.add(n.folder);
    }
    return Array.from(set).sort();
  }, [notes]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      for (const t of n.tags) {
        set.add(t);
      }
    }
    return Array.from(set).sort();
  }, [notes]);

  const filteredNotes = useMemo(
    () =>
      filterNotes(notes, {
        query,
        folder: folderFilter,
        tag: tagFilter,
        favoritesOnly,
      }),
    [notes, query, folderFilter, tagFilter, favoritesOnly],
  );

  const selectedNote = notes.find((n) => n.id === selectedId) ?? null;

  return (
    <div className={styles.notes}>
      <header className={styles.headerRow}>
        <div>
          <h2 className={styles.heading}>Developer Notes</h2>
          <p className={styles.subheading}>
            Markdown notes with live preview, folders, tags, and debounced
            IndexedDB autosave.
          </p>
        </div>

        <div className={styles.actions}>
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
            onClick={() => void handleExport()}
            disabled={notes.length === 0}
          >
            Export JSON
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => void handleCreateNote()}
          >
            New Note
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

      <div className={styles.filterBar} role="search" aria-label="Note filters">
        <input
          type="search"
          className={styles.input}
          placeholder="Search title, content, or tags..."
          aria-label="Search notes"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />

        <select
          className={styles.select}
          aria-label="Filter by folder"
          value={folderFilter}
          onChange={(event) => setFolderFilter(event.target.value)}
        >
          <option value="all">All folders</option>
          {availableFolders.map((folder) => (
            <option key={folder} value={folder}>
              {folder}
            </option>
          ))}
        </select>

        <select
          className={styles.select}
          aria-label="Filter by tag"
          value={tagFilter}
          onChange={(event) => setTagFilter(event.target.value)}
        >
          <option value="all">All tags</option>
          {availableTags.map((tag) => (
            <option key={tag} value={tag}>
              #{tag}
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
          <p className={styles.subheading}>Loading Developer Notes...</p>
        </Card>
      ) : (
        <div className={styles.workspaceGrid}>
          <div className={styles.listPanel}>
            {filteredNotes.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<NavIcon id="notes" size={18} />}
                  title={
                    notes.length === 0
                      ? 'No notes created yet'
                      : 'No matching notes'
                  }
                  description={
                    notes.length === 0
                      ? 'Create a Markdown note or import a JSON backup to get started.'
                      : 'Try clearing your search query or adjusting filters.'
                  }
                />
              </Card>
            ) : (
              filteredNotes.map((note) => {
                const isActive = note.id === selectedNote?.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    className={`${styles.noteItem} ${isActive ? styles.noteItemActive : ''}`}
                    onClick={() => void handleSelectNote(note)}
                  >
                    <div className={styles.noteTop}>
                      <span className={styles.noteTitle}>{note.title}</span>
                      <span className={styles.noteIcons}>
                        {note.isPinned && <span title="Pinned">📌</span>}
                        {note.isFavorite && <span title="Favorite">★</span>}
                      </span>
                    </div>
                    {note.content && (
                      <div className={styles.notePreviewLine}>
                        {note.content}
                      </div>
                    )}
                    <div className={styles.badgeRow}>
                      <span className={styles.badge}>{note.folder}</span>
                      {note.tags.slice(0, 2).map((tag) => (
                        <span key={tag} className={styles.badge}>
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div>
            {selectedNote ? (
              <Card>
                <div className={styles.editorToolbar}>
                  <div
                    className={styles.modeBar}
                    role="group"
                    aria-label="Editor view mode"
                  >
                    <button
                      type="button"
                      className={`${styles.modeBtn} ${editorMode === 'edit' ? styles.modeBtnActive : ''}`}
                      onClick={() => setEditorMode('edit')}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={`${styles.modeBtn} ${editorMode === 'split' ? styles.modeBtnActive : ''}`}
                      onClick={() => setEditorMode('split')}
                    >
                      Split
                    </button>
                    <button
                      type="button"
                      className={`${styles.modeBtn} ${editorMode === 'preview' ? styles.modeBtnActive : ''}`}
                      onClick={() => setEditorMode('preview')}
                    >
                      Preview
                    </button>
                  </div>

                  <div className={styles.actions}>
                    <span
                      className={`${styles.saveStatus} ${autosaveStatus === 'error' ? styles.saveStatusError : ''}`}
                      aria-live="polite"
                    >
                      {autosaveStatus === 'saving'
                        ? 'Saving...'
                        : autosaveStatus === 'saved'
                          ? 'Saved'
                          : autosaveStatus === 'error'
                            ? 'Save failed'
                            : ''}
                    </span>
                    <CopyButton value={fields.content} label="Copy Markdown" />
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void handleTogglePin(selectedNote)}
                      aria-pressed={selectedNote.isPinned}
                    >
                      {selectedNote.isPinned ? 'Pinned' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void handleToggleFavorite(selectedNote)}
                      aria-pressed={selectedNote.isFavorite}
                    >
                      {selectedNote.isFavorite ? '★ Favorited' : '☆ Favorite'}
                    </button>
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      onClick={() => setPendingDeleteId(selectedNote.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {pendingDeleteId === selectedNote.id && (
                  <div className={styles.confirmBox} role="alert">
                    <span>
                      Delete &ldquo;{selectedNote.title}&rdquo;? This cannot be
                      undone.
                    </span>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() =>
                          void handleDeleteConfirmed(selectedNote.id)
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

                <div className={styles.metaGrid}>
                  <div className={styles.field}>
                    <label htmlFor="note-title" className={styles.label}>
                      Title
                    </label>
                    <input
                      id="note-title"
                      type="text"
                      className={styles.input}
                      value={fields.title}
                      onChange={(event) =>
                        handleFieldChange({ title: event.target.value })
                      }
                    />
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="note-folder" className={styles.label}>
                      Folder
                    </label>
                    <input
                      id="note-folder"
                      type="text"
                      list="note-folder-options"
                      className={styles.input}
                      value={fields.folder}
                      onChange={(event) =>
                        handleFieldChange({ folder: event.target.value })
                      }
                    />
                    <datalist id="note-folder-options">
                      {availableFolders.map((f) => (
                        <option key={f} value={f} />
                      ))}
                    </datalist>
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="note-tags" className={styles.label}>
                      Tags (comma-separated)
                    </label>
                    <input
                      id="note-tags"
                      type="text"
                      className={styles.input}
                      placeholder="e.g. adr, api, notes"
                      value={fields.tagsText}
                      onChange={(event) =>
                        handleFieldChange({ tagsText: event.target.value })
                      }
                    />
                  </div>
                </div>

                {editorMode === 'split' ? (
                  <div className={styles.splitPane}>
                    <textarea
                      aria-label="Markdown editor"
                      className={styles.editorTextarea}
                      placeholder="# Write Markdown here..."
                      value={fields.content}
                      onChange={(event) =>
                        handleFieldChange({ content: event.target.value })
                      }
                      spellCheck={false}
                    />
                    <MarkdownPreview content={fields.content} />
                  </div>
                ) : editorMode === 'edit' ? (
                  <textarea
                    aria-label="Markdown editor"
                    className={styles.editorTextarea}
                    placeholder="# Write Markdown here..."
                    value={fields.content}
                    onChange={(event) =>
                      handleFieldChange({ content: event.target.value })
                    }
                    spellCheck={false}
                  />
                ) : (
                  <MarkdownPreview content={fields.content} />
                )}
              </Card>
            ) : (
              <Card>
                <EmptyState
                  icon={<NavIcon id="notes" size={18} />}
                  title="Select or create a note"
                  description="Choose a note from the list or create a new Markdown note."
                  action={
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={() => void handleCreateNote()}
                    >
                      New Note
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
