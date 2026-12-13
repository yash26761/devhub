import type { DeveloperNote, NoteDraft } from '../types/note';
import { buildNotePatchFromDraft } from '../utils/noteHelpers.ts';
import { IndexedDbStore, type ImportBatchResult } from './indexedDbStore.ts';

export type NoteImportSummary = ImportBatchResult<DeveloperNote>;

export interface NoteRepository {
  getAll(): Promise<DeveloperNote[]>;
  create(draft: NoteDraft): Promise<DeveloperNote>;
  update(id: string, patch: Partial<NoteDraft>): Promise<DeveloperNote>;
  remove(id: string): Promise<void>;
  importMany(incoming: readonly DeveloperNote[]): Promise<NoteImportSummary>;
}

function nextNoteId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `note-${globalThis.crypto.randomUUID()}`;
  }
  return `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function createNoteRecord(draft: NoteDraft): DeveloperNote {
  const normalized = buildNotePatchFromDraft(draft);
  const now = new Date().toISOString();
  return {
    id: nextNoteId(),
    title: normalized.title,
    content: normalized.content,
    folder: normalized.folder,
    tags: normalized.tags,
    isPinned: Boolean(normalized.isPinned),
    isFavorite: Boolean(normalized.isFavorite),
    createdAt: now,
    updatedAt: now,
  };
}

function applyNotePatch(
  existing: DeveloperNote,
  patch: Partial<NoteDraft>,
): DeveloperNote {
  return {
    ...existing,
    title:
      patch.title !== undefined
        ? patch.title.trim() || 'Untitled Note'
        : existing.title,
    content: patch.content !== undefined ? patch.content : existing.content,
    folder:
      patch.folder !== undefined
        ? patch.folder.trim() || 'General'
        : existing.folder,
    tags:
      patch.tags !== undefined
        ? patch.tags.map((t) => t.trim()).filter(Boolean)
        : existing.tags,
    isPinned:
      patch.isPinned !== undefined ? patch.isPinned : existing.isPinned,
    isFavorite:
      patch.isFavorite !== undefined ? patch.isFavorite : existing.isFavorite,
    updatedAt: new Date().toISOString(),
  };
}

export class IndexedDbNoteRepository implements NoteRepository {
  private readonly store = new IndexedDbStore<DeveloperNote>(
    'devhub-developer-notes',
    'notes',
    1,
  );

  getAll(): Promise<DeveloperNote[]> {
    return this.store.getAll();
  }

  create(draft: NoteDraft): Promise<DeveloperNote> {
    return this.store.add(createNoteRecord(draft));
  }

  update(id: string, patch: Partial<NoteDraft>): Promise<DeveloperNote> {
    return this.store.updateById(id, (existing) =>
      applyNotePatch(existing, patch),
    );
  }

  remove(id: string): Promise<void> {
    return this.store.remove(id);
  }

  importMany(incoming: readonly DeveloperNote[]): Promise<NoteImportSummary> {
    return this.store.importMany(incoming);
  }
}

export class InMemoryNoteRepository implements NoteRepository {
  private readonly store = new Map<string, DeveloperNote>();

  constructor(initial: readonly DeveloperNote[] = []) {
    for (const item of initial) {
      this.store.set(item.id, item);
    }
  }

  async getAll(): Promise<DeveloperNote[]> {
    return Array.from(this.store.values());
  }

  async create(draft: NoteDraft): Promise<DeveloperNote> {
    const note = createNoteRecord(draft);
    this.store.set(note.id, note);
    return note;
  }

  async update(id: string, patch: Partial<NoteDraft>): Promise<DeveloperNote> {
    const existing = this.store.get(id);
    if (!existing) {
      throw new Error(`Note "${id}" was not found.`);
    }
    const updated = applyNotePatch(existing, patch);
    this.store.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<void> {
    this.store.delete(id);
  }

  async importMany(
    incoming: readonly DeveloperNote[],
  ): Promise<NoteImportSummary> {
    const added: DeveloperNote[] = [];
    let skippedCount = 0;

    for (const item of incoming) {
      if (this.store.has(item.id)) {
        skippedCount += 1;
        continue;
      }
      this.store.set(item.id, item);
      added.push(item);
    }

    return { added, skippedCount };
  }
}

export const noteRepository: NoteRepository = new IndexedDbNoteRepository();
