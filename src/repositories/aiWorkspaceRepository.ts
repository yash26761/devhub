import { BUILTIN_PROMPT_IDS } from '../data/builtinPrompts.ts';
import type {
  AiRunbookNote,
  AiRunbookNoteDraft,
  AiWorkspaceBackupPayload,
  CustomPrompt,
  CustomPromptDraft,
  LocalProviderProfile,
} from '../types/aiWorkspace';
import { validateLocalProviderProfile } from '../utils/aiWorkspaceHelpers.ts';
import { IndexedDbStore } from './indexedDbStore.ts';

export interface AiWorkspaceImportSummary {
  addedPrompts: CustomPrompt[];
  skippedPrompts: number;
  addedNotes: AiRunbookNote[];
  skippedNotes: number;
}

export interface AiWorkspaceRepository {
  getPrompts(): Promise<CustomPrompt[]>;
  createPrompt(draft: CustomPromptDraft): Promise<CustomPrompt>;
  updatePrompt(
    id: string,
    patch: Partial<CustomPromptDraft>,
  ): Promise<CustomPrompt>;
  deletePrompt(id: string): Promise<void>;

  getNotes(): Promise<AiRunbookNote[]>;
  createNote(draft: AiRunbookNoteDraft): Promise<AiRunbookNote>;
  updateNote(
    id: string,
    patch: Partial<AiRunbookNoteDraft>,
  ): Promise<AiRunbookNote>;
  deleteNote(id: string): Promise<void>;

  importBackup(
    payload: AiWorkspaceBackupPayload,
  ): Promise<AiWorkspaceImportSummary>;
}

function nextId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildPrompt(draft: CustomPromptDraft): CustomPrompt {
  const now = new Date().toISOString();
  return {
    id: nextId('prompt'),
    title: draft.title.trim(),
    category: draft.category,
    description: draft.description.trim(),
    template: draft.template,
    tags: draft.tags.map((t) => t.trim()).filter(Boolean),
    isFavorite: Boolean(draft.isFavorite),
    source: 'custom',
    createdAt: now,
    updatedAt: now,
  };
}

function buildNote(draft: AiRunbookNoteDraft): AiRunbookNote {
  const now = new Date().toISOString();
  return {
    id: nextId('ainote'),
    title: draft.title.trim(),
    promptText: draft.promptText,
    responseNotes: draft.responseNotes,
    tags: draft.tags.map((t) => t.trim()).filter(Boolean),
    createdAt: now,
    updatedAt: now,
  };
}

export class IndexedDbAiWorkspaceRepository implements AiWorkspaceRepository {
  private readonly promptStore = new IndexedDbStore<CustomPrompt>(
    'devhub-ai-prompts',
    'prompts',
    1,
  );
  private readonly noteStore = new IndexedDbStore<AiRunbookNote>(
    'devhub-ai-notes',
    'notes',
    1,
  );

  getPrompts() {
    return this.promptStore.getAll();
  }

  createPrompt(draft: CustomPromptDraft) {
    return this.promptStore.add(buildPrompt(draft));
  }

  updatePrompt(id: string, patch: Partial<CustomPromptDraft>) {
    return this.promptStore.updateById(id, (existing) => ({
      ...existing,
      title: patch.title !== undefined ? patch.title.trim() : existing.title,
      category:
        patch.category !== undefined ? patch.category : existing.category,
      description:
        patch.description !== undefined
          ? patch.description.trim()
          : existing.description,
      template:
        patch.template !== undefined ? patch.template : existing.template,
      tags:
        patch.tags !== undefined
          ? patch.tags.map((t) => t.trim()).filter(Boolean)
          : existing.tags,
      isFavorite:
        patch.isFavorite !== undefined ? patch.isFavorite : existing.isFavorite,
      updatedAt: new Date().toISOString(),
    }));
  }

  deletePrompt(id: string) {
    return this.promptStore.remove(id);
  }

  getNotes() {
    return this.noteStore.getAll();
  }

  createNote(draft: AiRunbookNoteDraft) {
    return this.noteStore.add(buildNote(draft));
  }

  updateNote(id: string, patch: Partial<AiRunbookNoteDraft>) {
    return this.noteStore.updateById(id, (existing) => ({
      ...existing,
      title: patch.title !== undefined ? patch.title.trim() : existing.title,
      promptText:
        patch.promptText !== undefined
          ? patch.promptText
          : existing.promptText,
      responseNotes:
        patch.responseNotes !== undefined
          ? patch.responseNotes
          : existing.responseNotes,
      tags:
        patch.tags !== undefined
          ? patch.tags.map((t) => t.trim()).filter(Boolean)
          : existing.tags,
      updatedAt: new Date().toISOString(),
    }));
  }

  deleteNote(id: string) {
    return this.noteStore.remove(id);
  }

  async importBackup(
    payload: AiWorkspaceBackupPayload,
  ): Promise<AiWorkspaceImportSummary> {
    const promptRes = await this.promptStore.importMany(
      payload.prompts,
      BUILTIN_PROMPT_IDS,
    );
    const noteRes = await this.noteStore.importMany(payload.notes);

    return {
      addedPrompts: promptRes.added,
      skippedPrompts: promptRes.skippedCount,
      addedNotes: noteRes.added,
      skippedNotes: noteRes.skippedCount,
    };
  }
}

export class InMemoryAiWorkspaceRepository implements AiWorkspaceRepository {
  private readonly prompts = new Map<string, CustomPrompt>();
  private readonly notes = new Map<string, AiRunbookNote>();

  async getPrompts() {
    return Array.from(this.prompts.values());
  }

  async createPrompt(draft: CustomPromptDraft) {
    const record = buildPrompt(draft);
    this.prompts.set(record.id, record);
    return record;
  }

  async updatePrompt(id: string, patch: Partial<CustomPromptDraft>) {
    const existing = this.prompts.get(id);
    if (!existing) throw new Error(`Prompt "${id}" not found.`);
    const updated: CustomPrompt = {
      ...existing,
      title: patch.title !== undefined ? patch.title.trim() : existing.title,
      category:
        patch.category !== undefined ? patch.category : existing.category,
      description:
        patch.description !== undefined
          ? patch.description.trim()
          : existing.description,
      template:
        patch.template !== undefined ? patch.template : existing.template,
      tags:
        patch.tags !== undefined
          ? patch.tags.map((t) => t.trim()).filter(Boolean)
          : existing.tags,
      isFavorite:
        patch.isFavorite !== undefined ? patch.isFavorite : existing.isFavorite,
      updatedAt: new Date().toISOString(),
    };
    this.prompts.set(id, updated);
    return updated;
  }

  async deletePrompt(id: string) {
    this.prompts.delete(id);
  }

  async getNotes() {
    return Array.from(this.notes.values());
  }

  async createNote(draft: AiRunbookNoteDraft) {
    const record = buildNote(draft);
    this.notes.set(record.id, record);
    return record;
  }

  async updateNote(id: string, patch: Partial<AiRunbookNoteDraft>) {
    const existing = this.notes.get(id);
    if (!existing) throw new Error(`AI note "${id}" not found.`);
    const updated: AiRunbookNote = {
      ...existing,
      title: patch.title !== undefined ? patch.title.trim() : existing.title,
      promptText:
        patch.promptText !== undefined
          ? patch.promptText
          : existing.promptText,
      responseNotes:
        patch.responseNotes !== undefined
          ? patch.responseNotes
          : existing.responseNotes,
      tags:
        patch.tags !== undefined
          ? patch.tags.map((t) => t.trim()).filter(Boolean)
          : existing.tags,
      updatedAt: new Date().toISOString(),
    };
    this.notes.set(id, updated);
    return updated;
  }

  async deleteNote(id: string) {
    this.notes.delete(id);
  }

  async importBackup(
    payload: AiWorkspaceBackupPayload,
  ): Promise<AiWorkspaceImportSummary> {
    const addedPrompts: CustomPrompt[] = [];
    let skippedPrompts = 0;
    for (const p of payload.prompts) {
      if (BUILTIN_PROMPT_IDS.has(p.id) || this.prompts.has(p.id)) {
        skippedPrompts += 1;
        continue;
      }
      this.prompts.set(p.id, p);
      addedPrompts.push(p);
    }

    const addedNotes: AiRunbookNote[] = [];
    let skippedNotes = 0;
    for (const n of payload.notes) {
      if (this.notes.has(n.id)) {
        skippedNotes += 1;
        continue;
      }
      this.notes.set(n.id, n);
      addedNotes.push(n);
    }

    return { addedPrompts, skippedPrompts, addedNotes, skippedNotes };
  }
}

const PROFILE_STORAGE_KEY = 'devhub-ai-local-profile';
const BUILTIN_FAV_KEY = 'devhub-builtin-prompt-favorites';

export function loadLocalProviderProfile(): LocalProviderProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        const r = parsed as Record<string, unknown>;
        const validated = validateLocalProviderProfile({
          label: typeof r.label === 'string' ? r.label : '',
          baseUrl: typeof r.baseUrl === 'string' ? r.baseUrl : '',
          model: typeof r.model === 'string' ? r.model : '',
        });
        if (validated.ok) return validated.profile;
      }
    }
  } catch {
    // Ignore storage read errors.
  }
  return { label: '', baseUrl: '', model: '' };
}

export function saveLocalProviderProfile(profile: LocalProviderProfile): void {
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage write errors.
  }
}

export function loadBuiltinPromptFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(BUILTIN_FAV_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string');
    }
  } catch {
    // Ignore storage read errors.
  }
  return [];
}

export function saveBuiltinPromptFavorites(ids: readonly string[]): void {
  try {
    window.localStorage.setItem(BUILTIN_FAV_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage write errors.
  }
}

export const aiWorkspaceRepository: AiWorkspaceRepository =
  new IndexedDbAiWorkspaceRepository();
