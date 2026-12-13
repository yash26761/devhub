import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  BUILTIN_PROMPTS,
  PROMPT_CATEGORIES,
} from '../../data/builtinPrompts';
import {
  aiWorkspaceRepository,
  loadBuiltinPromptFavorites,
  loadLocalProviderProfile,
  saveBuiltinPromptFavorites,
  saveLocalProviderProfile,
} from '../../repositories/aiWorkspaceRepository';
import { noteRepository } from '../../repositories/noteRepository';
import type {
  AiRunbookNote,
  CustomPrompt,
  DisplayPrompt,
  LocalProviderProfile,
  PromptCategory,
} from '../../types/aiWorkspace';
import {
  extractPromptVariables,
  filterAiNotes,
  filterPrompts,
  parseAndValidateAiWorkspaceBackup,
  renderPromptTemplate,
  serializeAiWorkspaceBackup,
  validateLocalProviderProfile,
} from '../../utils/aiWorkspaceHelpers';
import { parseTagsInput } from '../../utils/snippetHelpers';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import { EmptyState } from '../EmptyState';
import { NavIcon } from '../Icons';
import styles from './AiWorkspace.module.css';

type AiTab = 'prompts' | 'notes' | 'profile';
type PromptEditorMode = 'compose' | 'create' | 'edit';
type NoteEditorMode = 'view' | 'create' | 'edit';

interface BannerState {
  type: 'success' | 'error';
  text: string;
}

export function AiWorkspaceView() {
  const [activeTab, setActiveTab] = useState<AiTab>('prompts');
  const [isLoading, setIsLoading] = useState(true);
  const [banner, setBanner] = useState<BannerState | null>(null);

  // Prompts state
  const [customPrompts, setCustomPrompts] = useState<CustomPrompt[]>([]);
  const [builtinFavIds, setBuiltinFavIds] = useState<string[]>(
    loadBuiltinPromptFavorites,
  );
  const [selectedPromptId, setSelectedPromptId] = useState<string | null>(
    BUILTIN_PROMPTS[0]?.id ?? null,
  );
  const [promptMode, setPromptMode] = useState<PromptEditorMode>('compose');
  const [confirmDeletePromptId, setConfirmDeletePromptId] = useState<
    string | null
  >(null);

  const [promptQuery, setPromptQuery] = useState('');
  const [promptCategory, setPromptCategory] = useState('all');
  const [promptSource, setPromptSource] = useState<'all' | 'builtin' | 'custom'>(
    'all',
  );
  const [promptFavOnly, setPromptFavOnly] = useState(false);

  // Composer variable values keyed by variable name
  const [varValues, setVarValues] = useState<Record<string, string>>({});

  // Custom Prompt Form fields
  const [pTitle, setPTitle] = useState('');
  const [pCat, setPCat] = useState<PromptCategory>('Custom');
  const [pDesc, setPDesc] = useState('');
  const [pTags, setPTags] = useState('');
  const [pTemplate, setPTemplate] = useState('');
  const [pFav, setPFav] = useState(false);

  // Local AI Notes state
  const [aiNotes, setAiNotes] = useState<AiRunbookNote[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [noteMode, setNoteMode] = useState<NoteEditorMode>('view');
  const [confirmDeleteNoteId, setConfirmDeleteNoteId] = useState<string | null>(
    null,
  );
  const [noteQuery, setNoteQuery] = useState('');
  const [noteTagFilter, setNoteTagFilter] = useState('all');

  const [nTitle, setNTitle] = useState('');
  const [nPromptText, setNPromptText] = useState('');
  const [nResponseNotes, setNResponseNotes] = useState('');
  const [nTags, setNTags] = useState('');

  // Optional local provider profile (metadata only)
  const [profile, setProfile] = useState<LocalProviderProfile>(
    loadLocalProviderProfile,
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [loadedPrompts, loadedNotes] = await Promise.all([
          aiWorkspaceRepository.getPrompts(),
          aiWorkspaceRepository.getNotes(),
        ]);
        if (!cancelled) {
          setCustomPrompts(loadedPrompts);
          setAiNotes(loadedNotes);
          if (loadedNotes[0]) {
            setSelectedNoteId(loadedNotes[0].id);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setBanner({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : 'Failed to load AI Workspace data from IndexedDB.',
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
    saveBuiltinPromptFavorites(builtinFavIds);
  }, [builtinFavIds]);

  const allPrompts = useMemo<DisplayPrompt[]>(() => {
    const favSet = new Set(builtinFavIds);
    const builtins: DisplayPrompt[] = BUILTIN_PROMPTS.map((p) => ({
      ...p,
      isFavorite: favSet.has(p.id),
    }));
    return [...customPrompts, ...builtins];
  }, [customPrompts, builtinFavIds]);

  const filteredPrompts = useMemo(
    () =>
      filterPrompts(allPrompts, {
        query: promptQuery,
        category: promptCategory,
        favoritesOnly: promptFavOnly,
        sourceFilter: promptSource,
      }),
    [allPrompts, promptQuery, promptCategory, promptFavOnly, promptSource],
  );

  const selectedPrompt =
    allPrompts.find((p) => p.id === selectedPromptId) ?? null;

  const detectedVariables = useMemo(
    () =>
      selectedPrompt ? extractPromptVariables(selectedPrompt.template) : [],
    [selectedPrompt],
  );

  const renderedPrompt = useMemo(
    () =>
      selectedPrompt
        ? renderPromptTemplate(selectedPrompt.template, varValues)
        : '',
    [selectedPrompt, varValues],
  );

  const handleTogglePromptFavorite = async (prompt: DisplayPrompt) => {
    if (prompt.source === 'builtin') {
      setBuiltinFavIds((prev) =>
        prev.includes(prompt.id)
          ? prev.filter((id) => id !== prompt.id)
          : [...prev, prompt.id],
      );
      return;
    }
    try {
      const updated = await aiWorkspaceRepository.updatePrompt(prompt.id, {
        isFavorite: !prompt.isFavorite,
      });
      setCustomPrompts((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p)),
      );
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update favorite.',
      });
    }
  };

  const handleDuplicatePrompt = async (prompt: DisplayPrompt) => {
    try {
      const created = await aiWorkspaceRepository.createPrompt({
        title: `${prompt.title} (Copy)`,
        category: prompt.category,
        description: prompt.description,
        template: prompt.template,
        tags: [...prompt.tags],
        isFavorite: false,
      });
      setCustomPrompts((prev) => [created, ...prev]);
      setSelectedPromptId(created.id);
      setPromptMode('compose');
      setBanner({
        type: 'success',
        text: `Duplicated "${prompt.title}" to custom prompts.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to duplicate prompt.',
      });
    }
  };

  const openCreatePrompt = () => {
    setPTitle('');
    setPCat('Custom');
    setPDesc('');
    setPTags('');
    setPTemplate('');
    setPFav(false);
    setConfirmDeletePromptId(null);
    setPromptMode('create');
  };

  const openEditPrompt = (prompt: DisplayPrompt) => {
    setPTitle(prompt.title);
    setPCat(prompt.category);
    setPDesc(prompt.description);
    setPTags(prompt.tags.join(', '));
    setPTemplate(prompt.template);
    setPFav(prompt.isFavorite);
    setConfirmDeletePromptId(null);
    setPromptMode('edit');
  };

  const handleSavePrompt = async (event: FormEvent) => {
    event.preventDefault();
    if (!pTitle.trim() || !pTemplate.trim()) {
      setBanner({
        type: 'error',
        text: 'Prompt title and template are required.',
      });
      return;
    }
    try {
      if (
        promptMode === 'edit' &&
        selectedPrompt &&
        selectedPrompt.source === 'custom'
      ) {
        const updated = await aiWorkspaceRepository.updatePrompt(
          selectedPrompt.id,
          {
            title: pTitle,
            category: pCat,
            description: pDesc,
            template: pTemplate,
            tags: parseTagsInput(pTags),
            isFavorite: pFav,
          },
        );
        setCustomPrompts((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p)),
        );
        setPromptMode('compose');
        setBanner({ type: 'success', text: 'Custom prompt updated.' });
      } else {
        const created = await aiWorkspaceRepository.createPrompt({
          title: pTitle,
          category: pCat,
          description: pDesc,
          template: pTemplate,
          tags: parseTagsInput(pTags),
          isFavorite: pFav,
        });
        setCustomPrompts((prev) => [created, ...prev]);
        setSelectedPromptId(created.id);
        setPromptMode('compose');
        setBanner({ type: 'success', text: 'Custom prompt created.' });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save prompt.',
      });
    }
  };

  const handleDeletePrompt = async (id: string) => {
    try {
      await aiWorkspaceRepository.deletePrompt(id);
      const remaining = customPrompts.filter((p) => p.id !== id);
      setCustomPrompts(remaining);
      setConfirmDeletePromptId(null);
      setSelectedPromptId(remaining[0]?.id ?? BUILTIN_PROMPTS[0]?.id ?? null);
      setPromptMode('compose');
      setBanner({ type: 'success', text: 'Custom prompt deleted.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete prompt.',
      });
    }
  };

  // Notes handlers
  const availableNoteTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of aiNotes) {
      for (const t of n.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [aiNotes]);

  const filteredNotes = useMemo(
    () => filterAiNotes(aiNotes, noteQuery, noteTagFilter),
    [aiNotes, noteQuery, noteTagFilter],
  );

  const selectedNote = aiNotes.find((n) => n.id === selectedNoteId) ?? null;

  const openCreateNote = (prefillTitle = '', prefillPrompt = '') => {
    setNTitle(prefillTitle);
    setNPromptText(prefillPrompt);
    setNResponseNotes('');
    setNTags('');
    setConfirmDeleteNoteId(null);
    setNoteMode('create');
    setActiveTab('notes');
  };

  const openEditNote = (note: AiRunbookNote) => {
    setNTitle(note.title);
    setNPromptText(note.promptText);
    setNResponseNotes(note.responseNotes);
    setNTags(note.tags.join(', '));
    setConfirmDeleteNoteId(null);
    setNoteMode('edit');
  };

  const handleSaveNote = async (event: FormEvent) => {
    event.preventDefault();
    if (!nTitle.trim()) {
      setBanner({ type: 'error', text: 'Note title is required.' });
      return;
    }
    try {
      if (noteMode === 'edit' && selectedNote) {
        const updated = await aiWorkspaceRepository.updateNote(
          selectedNote.id,
          {
            title: nTitle,
            promptText: nPromptText,
            responseNotes: nResponseNotes,
            tags: parseTagsInput(nTags),
          },
        );
        setAiNotes((prev) =>
          prev.map((n) => (n.id === updated.id ? updated : n)),
        );
        setNoteMode('view');
        setBanner({ type: 'success', text: 'AI note updated.' });
      } else {
        const created = await aiWorkspaceRepository.createNote({
          title: nTitle,
          promptText: nPromptText,
          responseNotes: nResponseNotes,
          tags: parseTagsInput(nTags),
        });
        setAiNotes((prev) => [created, ...prev]);
        setSelectedNoteId(created.id);
        setNoteMode('view');
        setBanner({ type: 'success', text: 'AI note saved.' });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save AI note.',
      });
    }
  };

  const handleDeleteNote = async (id: string) => {
    try {
      await aiWorkspaceRepository.deleteNote(id);
      const remaining = aiNotes.filter((n) => n.id !== id);
      setAiNotes(remaining);
      setConfirmDeleteNoteId(null);
      setSelectedNoteId(remaining[0]?.id ?? null);
      setNoteMode('view');
      setBanner({ type: 'success', text: 'AI note deleted.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete AI note.',
      });
    }
  };

  const handleSendToDeveloperNotes = async (note: AiRunbookNote) => {
    try {
      await noteRepository.create({
        title: note.title,
        content: `# ${note.title}\n\n## Prompt Used\n\`\`\`\n${note.promptText}\n\`\`\`\n\n## Response Notes\n${note.responseNotes}`,
        folder: 'AI Runbooks',
        tags: ['ai-workspace', ...note.tags],
        isPinned: false,
        isFavorite: false,
      });
      setBanner({
        type: 'success',
        text: `Copied "${note.title}" to Developer Notes.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to copy note to Developer Notes.',
      });
    }
  };

  const handleSaveProfile = (event: FormEvent) => {
    event.preventDefault();
    const validated = validateLocalProviderProfile(profile);
    if (!validated.ok) {
      setBanner({ type: 'error', text: validated.error });
      return;
    }
    setProfile(validated.profile);
    saveLocalProviderProfile(validated.profile);
    setBanner({
      type: 'success',
      text: 'Local provider metadata saved (no network requests made).',
    });
  };

  const handleExport = () => {
    const json = serializeAiWorkspaceBackup(customPrompts, aiNotes);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `devhub-ai-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setBanner({ type: 'success', text: 'AI Workspace backup exported.' });
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const parsed = parseAndValidateAiWorkspaceBackup(await file.text());
      if (!parsed.ok) {
        setBanner({ type: 'error', text: parsed.error });
        return;
      }
      const summary = await aiWorkspaceRepository.importBackup(parsed.payload);
      if (summary.addedPrompts.length > 0) {
        setCustomPrompts((prev) => [...summary.addedPrompts, ...prev]);
      }
      if (summary.addedNotes.length > 0) {
        setAiNotes((prev) => [...summary.addedNotes, ...prev]);
      }
      setBanner({
        type: 'success',
        text: `Imported ${summary.addedPrompts.length} prompt(s) and ${summary.addedNotes.length} note(s); skipped ${summary.skippedPrompts + summary.skippedNotes} existing.`,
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
    <div className={styles.ai}>
      <header className={styles.headerRow}>
        <div>
          <h2 className={styles.heading}>AI Workspace</h2>
          <p className={styles.subheading}>
            Local-first prompt library, variable composer, and AI runbook notes.
            No external AI API calls.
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
            onClick={handleExport}
          >
            Export JSON
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={openCreatePrompt}
          >
            New Prompt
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

      <div className={styles.tabBar} role="tablist" aria-label="AI Workspace sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'prompts'}
          className={`${styles.tabBtn} ${activeTab === 'prompts' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('prompts')}
        >
          Prompt Library & Composer ({allPrompts.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'notes'}
          className={`${styles.tabBtn} ${activeTab === 'notes' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('notes')}
        >
          Local AI Notes ({aiNotes.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'profile'}
          className={`${styles.tabBtn} ${activeTab === 'profile' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('profile')}
        >
          Local Provider Profile
        </button>
      </div>

      {isLoading ? (
        <Card>
          <p className={styles.subheading}>Loading AI Workspace...</p>
        </Card>
      ) : activeTab === 'prompts' ? (
        <>
          <div className={styles.filterBar} role="search" aria-label="Prompt filters">
            <input
              type="search"
              className={styles.input}
              placeholder="Search prompts, templates, or tags..."
              aria-label="Search prompts"
              value={promptQuery}
              onChange={(e) => setPromptQuery(e.target.value)}
            />
            <select
              className={styles.select}
              aria-label="Filter by category"
              value={promptCategory}
              onChange={(e) => setPromptCategory(e.target.value)}
            >
              <option value="all">All categories</option>
              {PROMPT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              className={styles.select}
              aria-label="Filter by source"
              value={promptSource}
              onChange={(e) =>
                setPromptSource(e.target.value as 'all' | 'builtin' | 'custom')
              }
            >
              <option value="all">Built-in & Custom</option>
              <option value="builtin">Built-in only</option>
              <option value="custom">Custom only</option>
            </select>
            <button
              type="button"
              className={`${styles.favToggle} ${promptFavOnly ? styles.favToggleActive : ''}`}
              aria-pressed={promptFavOnly}
              onClick={() => setPromptFavOnly((prev) => !prev)}
            >
              {promptFavOnly ? '★ Favorites' : '☆ Favorites'}
            </button>
          </div>

          <div className={styles.workspaceGrid}>
            <div className={styles.listPanel}>
              {filteredPrompts.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={<NavIcon id="ai-workspace" size={18} />}
                    title="No matching prompts"
                    description="Adjust your search query or filters, or create a custom prompt."
                  />
                </Card>
              ) : (
                filteredPrompts.map((item) => {
                  const isActive =
                    promptMode === 'compose' && item.id === selectedPrompt?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`${styles.itemBtn} ${isActive ? styles.itemBtnActive : ''}`}
                      onClick={() => {
                        setSelectedPromptId(item.id);
                        setPromptMode('compose');
                        setConfirmDeletePromptId(null);
                      }}
                    >
                      <div className={styles.itemTop}>
                        <span className={styles.itemTitle}>{item.title}</span>
                        {item.isFavorite && <span>★</span>}
                      </div>
                      <div className={styles.badgeRow}>
                        <span className={styles.badge}>{item.category}</span>
                        <span
                          className={`${styles.badge} ${item.source === 'builtin' ? styles.badgeAccent : ''}`}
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
              {promptMode === 'create' || promptMode === 'edit' ? (
                <Card
                  title={
                    promptMode === 'edit'
                      ? 'Edit Custom Prompt'
                      : 'New Custom Prompt'
                  }
                  subtitle="Use {{variable}} syntax for composer inputs"
                >
                  <form className={styles.formGrid} onSubmit={handleSavePrompt}>
                    <div className={styles.twoCol}>
                      <div className={styles.field}>
                        <label htmlFor="ai-p-title" className={styles.label}>
                          Title *
                        </label>
                        <input
                          id="ai-p-title"
                          type="text"
                          className={styles.input}
                          value={pTitle}
                          onChange={(e) => setPTitle(e.target.value)}
                        />
                      </div>
                      <div className={styles.field}>
                        <label htmlFor="ai-p-cat" className={styles.label}>
                          Category
                        </label>
                        <select
                          id="ai-p-cat"
                          className={styles.select}
                          value={pCat}
                          onChange={(e) =>
                            setPCat(e.target.value as PromptCategory)
                          }
                        >
                          {PROMPT_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="ai-p-desc" className={styles.label}>
                        Description
                      </label>
                      <input
                        id="ai-p-desc"
                        type="text"
                        className={styles.input}
                        value={pDesc}
                        onChange={(e) => setPDesc(e.target.value)}
                      />
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="ai-p-tags" className={styles.label}>
                        Tags (comma-separated)
                      </label>
                      <input
                        id="ai-p-tags"
                        type="text"
                        className={styles.input}
                        value={pTags}
                        onChange={(e) => setPTags(e.target.value)}
                      />
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="ai-p-tpl" className={styles.label}>
                        Prompt Template *
                      </label>
                      <textarea
                        id="ai-p-tpl"
                        className={styles.textarea}
                        placeholder="e.g. Review {{language}} code: {{code}}"
                        value={pTemplate}
                        onChange={(e) => setPTemplate(e.target.value)}
                      />
                    </div>

                    <label className={styles.actions}>
                      <input
                        type="checkbox"
                        checked={pFav}
                        onChange={(e) => setPFav(e.target.checked)}
                      />
                      <span>Mark as favorite</span>
                    </label>

                    <div className={styles.actions}>
                      <button type="submit" className={styles.primaryBtn}>
                        {promptMode === 'edit'
                          ? 'Save Changes'
                          : 'Create Prompt'}
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => setPromptMode('compose')}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </Card>
              ) : selectedPrompt ? (
                <Card>
                  <div className={styles.headerRow}>
                    <div>
                      <h3 className={styles.itemTitle}>
                        {selectedPrompt.title}
                      </h3>
                      {selectedPrompt.description && (
                        <p className={styles.subheading}>
                          {selectedPrompt.description}
                        </p>
                      )}
                    </div>

                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() =>
                          void handleTogglePromptFavorite(selectedPrompt)
                        }
                      >
                        {selectedPrompt.isFavorite
                          ? '★ Favorited'
                          : '☆ Favorite'}
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() =>
                          void handleDuplicatePrompt(selectedPrompt)
                        }
                      >
                        Duplicate
                      </button>
                      {selectedPrompt.source === 'custom' && (
                        <>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() => openEditPrompt(selectedPrompt)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            onClick={() =>
                              setConfirmDeletePromptId(selectedPrompt.id)
                            }
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {confirmDeletePromptId === selectedPrompt.id && (
                    <div className={styles.confirmBox} role="alert">
                      <span>
                        Delete custom prompt &ldquo;{selectedPrompt.title}
                        &rdquo;?
                      </span>
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          onClick={() =>
                            void handleDeletePrompt(selectedPrompt.id)
                          }
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => setConfirmDeletePromptId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {detectedVariables.length > 0 && (
                    <div className={styles.formGrid}>
                      <span className={styles.label}>
                        Composer Variables ({detectedVariables.length})
                      </span>
                      <div className={styles.twoCol}>
                        {detectedVariables.map((varName) => (
                          <div key={varName} className={styles.field}>
                            <label
                              htmlFor={`var-${varName}`}
                              className={styles.label}
                            >
                              {varName}
                            </label>
                            <input
                              id={`var-${varName}`}
                              type="text"
                              className={styles.input}
                              placeholder={`Value for {{${varName}}}`}
                              value={varValues[varName] ?? ''}
                              onChange={(e) =>
                                setVarValues((prev) => ({
                                  ...prev,
                                  [varName]: e.target.value,
                                }))
                              }
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className={styles.previewBox}>
                    <div className={styles.previewHeader}>
                      <span>Completed Prompt Preview</span>
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() =>
                            openCreateNote(
                              `${selectedPrompt.title} Runbook`,
                              renderedPrompt,
                            )
                          }
                        >
                          Save to AI Notes
                        </button>
                        <CopyButton
                          value={renderedPrompt}
                          label="Copy Prompt"
                        />
                      </div>
                    </div>
                    <pre className={styles.previewPre}>{renderedPrompt}</pre>
                  </div>
                </Card>
              ) : (
                <Card>
                  <EmptyState
                    icon={<NavIcon id="ai-workspace" size={18} />}
                    title="Select a prompt"
                    description="Choose a built-in or custom prompt to fill variables and copy."
                  />
                </Card>
              )}
            </div>
          </div>
        </>
      ) : activeTab === 'notes' ? (
        <>
          <div className={styles.headerRow}>
            <div className={styles.twoCol} style={{ flex: 1 }}>
              <input
                type="search"
                className={styles.input}
                placeholder="Search AI notes..."
                aria-label="Search AI notes"
                value={noteQuery}
                onChange={(e) => setNoteQuery(e.target.value)}
              />
              <select
                className={styles.select}
                aria-label="Filter AI notes by tag"
                value={noteTagFilter}
                onChange={(e) => setNoteTagFilter(e.target.value)}
              >
                <option value="all">All tags</option>
                {availableNoteTags.map((t) => (
                  <option key={t} value={t}>
                    #{t}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => openCreateNote()}
            >
              New AI Note
            </button>
          </div>

          <div className={styles.workspaceGrid}>
            <div className={styles.listPanel}>
              {filteredNotes.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={<NavIcon id="ai-workspace" size={18} />}
                    title="No AI runbook notes yet"
                    description="Save prompts used and external AI outputs locally."
                  />
                </Card>
              ) : (
                filteredNotes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className={`${styles.itemBtn} ${noteMode === 'view' && n.id === selectedNote?.id ? styles.itemBtnActive : ''}`}
                    onClick={() => {
                      setSelectedNoteId(n.id);
                      setNoteMode('view');
                      setConfirmDeleteNoteId(null);
                    }}
                  >
                    <span className={styles.itemTitle}>{n.title}</span>
                    <div className={styles.badgeRow}>
                      {n.tags.map((t) => (
                        <span key={t} className={styles.badge}>
                          #{t}
                        </span>
                      ))}
                    </div>
                  </button>
                ))
              )}
            </div>

            <div>
              {noteMode === 'create' || noteMode === 'edit' ? (
                <Card
                  title={
                    noteMode === 'edit' ? 'Edit AI Note' : 'New Local AI Note'
                  }
                >
                  <form className={styles.formGrid} onSubmit={handleSaveNote}>
                    <div className={styles.field}>
                      <label htmlFor="ai-n-title" className={styles.label}>
                        Title *
                      </label>
                      <input
                        id="ai-n-title"
                        type="text"
                        className={styles.input}
                        value={nTitle}
                        onChange={(e) => setNTitle(e.target.value)}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="ai-n-tags" className={styles.label}>
                        Tags (comma-separated)
                      </label>
                      <input
                        id="ai-n-tags"
                        type="text"
                        className={styles.input}
                        value={nTags}
                        onChange={(e) => setNTags(e.target.value)}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="ai-n-prompt" className={styles.label}>
                        Prompt Used
                      </label>
                      <textarea
                        id="ai-n-prompt"
                        className={styles.textarea}
                        value={nPromptText}
                        onChange={(e) => setNPromptText(e.target.value)}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="ai-n-resp" className={styles.label}>
                        Response Notes
                      </label>
                      <textarea
                        id="ai-n-resp"
                        className={styles.textarea}
                        value={nResponseNotes}
                        onChange={(e) => setNResponseNotes(e.target.value)}
                      />
                    </div>
                    <div className={styles.actions}>
                      <button type="submit" className={styles.primaryBtn}>
                        Save Note
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => setNoteMode('view')}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </Card>
              ) : selectedNote ? (
                <Card>
                  <div className={styles.headerRow}>
                    <h3 className={styles.itemTitle}>{selectedNote.title}</h3>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() =>
                          void handleSendToDeveloperNotes(selectedNote)
                        }
                      >
                        Send to Developer Notes
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => openEditNote(selectedNote)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() =>
                          setConfirmDeleteNoteId(selectedNote.id)
                        }
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {confirmDeleteNoteId === selectedNote.id && (
                    <div className={styles.confirmBox} role="alert">
                      <span>Delete &ldquo;{selectedNote.title}&rdquo;?</span>
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          onClick={() =>
                            void handleDeleteNote(selectedNote.id)
                          }
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => setConfirmDeleteNoteId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className={styles.previewBox}>
                    <div className={styles.previewHeader}>
                      <span>Prompt Used</span>
                      <CopyButton value={selectedNote.promptText} />
                    </div>
                    <pre className={styles.previewPre}>
                      {selectedNote.promptText || '(none)'}
                    </pre>
                  </div>

                  <div className={styles.previewBox}>
                    <div className={styles.previewHeader}>
                      <span>Response Notes</span>
                      <CopyButton value={selectedNote.responseNotes} />
                    </div>
                    <pre className={styles.previewPre}>
                      {selectedNote.responseNotes || '(none)'}
                    </pre>
                  </div>

                  <span className={styles.subheading}>
                    Updated{' '}
                    {new Date(selectedNote.updatedAt).toLocaleString()}
                  </span>
                </Card>
              ) : (
                <Card>
                  <EmptyState
                    icon={<NavIcon id="ai-workspace" size={18} />}
                    title="Select or create an AI note"
                    description="Record external AI prompts and key takeaways locally."
                  />
                </Card>
              )}
            </div>
          </div>
        </>
      ) : (
        <Card
          title="Optional Local Provider Profile"
          subtitle="Configuration metadata only"
        >
          <div className={styles.infoNotice}>
            This form stores non-secret local runtime metadata only (for
            reference). DEVHUB never stores API keys and never sends automatic
            HTTP requests or connection tests.
          </div>

          <form className={styles.formGrid} onSubmit={handleSaveProfile}>
            <div className={styles.field}>
              <label htmlFor="ai-prof-label" className={styles.label}>
                Provider Label
              </label>
              <input
                id="ai-prof-label"
                type="text"
                className={styles.input}
                placeholder="e.g. Ollama (Local)"
                value={profile.label}
                onChange={(e) =>
                  setProfile((prev) => ({ ...prev, label: e.target.value }))
                }
              />
            </div>

            <div className={styles.twoCol}>
              <div className={styles.field}>
                <label htmlFor="ai-prof-url" className={styles.label}>
                  Local Endpoint URL (HTTP/HTTPS)
                </label>
                <input
                  id="ai-prof-url"
                  type="url"
                  className={styles.input}
                  placeholder="http://localhost:11434"
                  value={profile.baseUrl}
                  onChange={(e) =>
                    setProfile((prev) => ({ ...prev, baseUrl: e.target.value }))
                  }
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="ai-prof-model" className={styles.label}>
                  Model Name
                </label>
                <input
                  id="ai-prof-model"
                  type="text"
                  className={styles.input}
                  placeholder="e.g. llama3.2"
                  value={profile.model}
                  onChange={(e) =>
                    setProfile((prev) => ({ ...prev, model: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className={styles.actions}>
              <button type="submit" className={styles.primaryBtn}>
                Save Metadata
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => {
                  const empty = { label: '', baseUrl: '', model: '' };
                  setProfile(empty);
                  saveLocalProviderProfile(empty);
                  setBanner({
                    type: 'success',
                    text: 'Local provider metadata cleared.',
                  });
                }}
              >
                Clear
              </button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
