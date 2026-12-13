import { BUILTIN_COMMAND_IDS } from '../data/builtinCommands.ts';
import type { CommandDraft, CustomCommand } from '../types/command';
import { IndexedDbStore, type ImportBatchResult } from './indexedDbStore.ts';

export type CommandImportSummary = ImportBatchResult<CustomCommand>;

export interface CommandRepository {
  getAll(): Promise<CustomCommand[]>;
  create(draft: CommandDraft): Promise<CustomCommand>;
  update(id: string, patch: Partial<CommandDraft>): Promise<CustomCommand>;
  remove(id: string): Promise<void>;
  importMany(incoming: readonly CustomCommand[]): Promise<CommandImportSummary>;
}

function nextCommandId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `cmd-${globalThis.crypto.randomUUID()}`;
  }
  return `cmd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function createCustomCommandRecord(draft: CommandDraft): CustomCommand {
  const now = new Date().toISOString();
  return {
    id: nextCommandId(),
    name: draft.name.trim(),
    command: draft.command.trim(),
    description: draft.description.trim(),
    category: draft.category,
    tags: draft.tags.map((t) => t.trim()).filter(Boolean),
    example: draft.example?.trim() || undefined,
    argumentsNote: draft.argumentsNote?.trim() || undefined,
    source: 'custom',
    isFavorite: Boolean(draft.isFavorite),
    createdAt: now,
    updatedAt: now,
  };
}

function applyCommandPatch(
  existing: CustomCommand,
  patch: Partial<CommandDraft>,
): CustomCommand {
  return {
    ...existing,
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    command:
      patch.command !== undefined ? patch.command.trim() : existing.command,
    description:
      patch.description !== undefined
        ? patch.description.trim()
        : existing.description,
    category: patch.category !== undefined ? patch.category : existing.category,
    tags:
      patch.tags !== undefined
        ? patch.tags.map((t) => t.trim()).filter(Boolean)
        : existing.tags,
    example:
      patch.example !== undefined
        ? patch.example.trim() || undefined
        : existing.example,
    argumentsNote:
      patch.argumentsNote !== undefined
        ? patch.argumentsNote.trim() || undefined
        : existing.argumentsNote,
    isFavorite:
      patch.isFavorite !== undefined ? patch.isFavorite : existing.isFavorite,
    updatedAt: new Date().toISOString(),
  };
}

export class IndexedDbCommandRepository implements CommandRepository {
  private readonly store = new IndexedDbStore<CustomCommand>(
    'devhub-command-center',
    'commands',
    1,
  );

  getAll(): Promise<CustomCommand[]> {
    return this.store.getAll();
  }

  create(draft: CommandDraft): Promise<CustomCommand> {
    return this.store.add(createCustomCommandRecord(draft));
  }

  update(id: string, patch: Partial<CommandDraft>): Promise<CustomCommand> {
    return this.store.updateById(id, (existing) =>
      applyCommandPatch(existing, patch),
    );
  }

  remove(id: string): Promise<void> {
    return this.store.remove(id);
  }

  importMany(incoming: readonly CustomCommand[]): Promise<CommandImportSummary> {
    return this.store.importMany(incoming, BUILTIN_COMMAND_IDS);
  }
}

export class InMemoryCommandRepository implements CommandRepository {
  private readonly store = new Map<string, CustomCommand>();

  constructor(initial: readonly CustomCommand[] = []) {
    for (const item of initial) {
      this.store.set(item.id, item);
    }
  }

  async getAll(): Promise<CustomCommand[]> {
    return Array.from(this.store.values());
  }

  async create(draft: CommandDraft): Promise<CustomCommand> {
    const record = createCustomCommandRecord(draft);
    this.store.set(record.id, record);
    return record;
  }

  async update(
    id: string,
    patch: Partial<CommandDraft>,
  ): Promise<CustomCommand> {
    const existing = this.store.get(id);
    if (!existing) {
      throw new Error(`Command "${id}" was not found.`);
    }
    const updated = applyCommandPatch(existing, patch);
    this.store.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<void> {
    this.store.delete(id);
  }

  async importMany(
    incoming: readonly CustomCommand[],
  ): Promise<CommandImportSummary> {
    const added: CustomCommand[] = [];
    let skippedCount = 0;

    for (const item of incoming) {
      if (BUILTIN_COMMAND_IDS.has(item.id) || this.store.has(item.id)) {
        skippedCount += 1;
        continue;
      }
      this.store.set(item.id, item);
      added.push(item);
    }

    return { added, skippedCount };
  }
}

export const commandRepository: CommandRepository =
  new IndexedDbCommandRepository();
