import type { CodeSnippet, SnippetDraft } from '../types/snippet';
import { IndexedDbStore, type ImportBatchResult } from './indexedDbStore.ts';

export type ImportSummary = ImportBatchResult<CodeSnippet>;

export interface SnippetRepository {
  getAll(): Promise<CodeSnippet[]>;
  create(draft: SnippetDraft): Promise<CodeSnippet>;
  update(id: string, patch: Partial<SnippetDraft>): Promise<CodeSnippet>;
  remove(id: string): Promise<void>;
  importMany(incoming: readonly CodeSnippet[]): Promise<ImportSummary>;
}

function nextSnippetId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function createSnippetRecord(draft: SnippetDraft): CodeSnippet {
  const now = new Date().toISOString();
  return {
    id: nextSnippetId(),
    title: draft.title.trim(),
    description: draft.description.trim(),
    language: draft.language.trim() || 'Other',
    code: draft.code,
    category: draft.category.trim() || 'General',
    tags: draft.tags.map((t) => t.trim()).filter(Boolean),
    isFavorite: Boolean(draft.isFavorite),
    createdAt: now,
    updatedAt: now,
  };
}

function applySnippetPatch(
  existing: CodeSnippet,
  patch: Partial<SnippetDraft>,
): CodeSnippet {
  return {
    ...existing,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    description:
      patch.description !== undefined
        ? patch.description.trim()
        : existing.description,
    language:
      patch.language !== undefined
        ? patch.language.trim() || 'Other'
        : existing.language,
    code: patch.code !== undefined ? patch.code : existing.code,
    category:
      patch.category !== undefined
        ? patch.category.trim() || 'General'
        : existing.category,
    tags:
      patch.tags !== undefined
        ? patch.tags.map((t) => t.trim()).filter(Boolean)
        : existing.tags,
    isFavorite:
      patch.isFavorite !== undefined ? patch.isFavorite : existing.isFavorite,
    updatedAt: new Date().toISOString(),
  };
}

export class IndexedDbSnippetRepository implements SnippetRepository {
  private readonly store = new IndexedDbStore<CodeSnippet>(
    'devhub-code-vault',
    'snippets',
    1,
  );

  getAll(): Promise<CodeSnippet[]> {
    return this.store.getAll();
  }

  create(draft: SnippetDraft): Promise<CodeSnippet> {
    return this.store.add(createSnippetRecord(draft));
  }

  update(id: string, patch: Partial<SnippetDraft>): Promise<CodeSnippet> {
    return this.store.updateById(id, (existing) =>
      applySnippetPatch(existing, patch),
    );
  }

  remove(id: string): Promise<void> {
    return this.store.remove(id);
  }

  importMany(incoming: readonly CodeSnippet[]): Promise<ImportSummary> {
    return this.store.importMany(incoming);
  }
}

export class InMemorySnippetRepository implements SnippetRepository {
  private readonly store = new Map<string, CodeSnippet>();

  constructor(initial: readonly CodeSnippet[] = []) {
    for (const item of initial) {
      this.store.set(item.id, item);
    }
  }

  async getAll(): Promise<CodeSnippet[]> {
    return Array.from(this.store.values());
  }

  async create(draft: SnippetDraft): Promise<CodeSnippet> {
    const snippet = createSnippetRecord(draft);
    this.store.set(snippet.id, snippet);
    return snippet;
  }

  async update(id: string, patch: Partial<SnippetDraft>): Promise<CodeSnippet> {
    const existing = this.store.get(id);
    if (!existing) {
      throw new Error(`Snippet "${id}" was not found.`);
    }
    const updated = applySnippetPatch(existing, patch);
    this.store.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<void> {
    this.store.delete(id);
  }

  async importMany(incoming: readonly CodeSnippet[]): Promise<ImportSummary> {
    const added: CodeSnippet[] = [];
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

export const snippetRepository: SnippetRepository =
  new IndexedDbSnippetRepository();
