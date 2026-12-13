import type {
  DeveloperNote,
  NoteBackupPayload,
  NoteDraft,
  NoteFilter,
} from '../types/note';

export const COMMON_NOTE_FOLDERS: readonly string[] = [
  'General',
  'Architecture',
  'Runbooks',
  'Meetings',
  'Ideas',
];

export function filterNotes(
  notes: readonly DeveloperNote[],
  filter: NoteFilter,
): DeveloperNote[] {
  const query = filter.query.trim().toLowerCase();

  return [...notes]
    .filter((note) => {
      if (filter.favoritesOnly && !note.isFavorite) {
        return false;
      }
      if (filter.folder !== 'all' && note.folder !== filter.folder) {
        return false;
      }
      if (
        filter.tag !== 'all' &&
        !note.tags.some((t) => t.toLowerCase() === filter.tag.toLowerCase())
      ) {
        return false;
      }
      if (!query) {
        return true;
      }
      const inTitle = note.title.toLowerCase().includes(query);
      const inContent = note.content.toLowerCase().includes(query);
      const inTags = note.tags.some((t) => t.toLowerCase().includes(query));
      return inTitle || inContent || inTags;
    })
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) {
        return a.isPinned ? -1 : 1;
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function serializeNotesBackup(notes: readonly DeveloperNote[]): string {
  const payload: NoteBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    notes: [...notes],
  };
  return JSON.stringify(payload, null, 2);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidNoteRecord(value: unknown): value is DeveloperNote {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const r = value as Record<string, unknown>;
  return (
    isNonEmptyString(r.id) &&
    typeof r.title === 'string' &&
    typeof r.content === 'string' &&
    isNonEmptyString(r.folder) &&
    Array.isArray(r.tags) &&
    r.tags.every((t) => typeof t === 'string') &&
    typeof r.isPinned === 'boolean' &&
    typeof r.isFavorite === 'boolean' &&
    isNonEmptyString(r.createdAt) &&
    isNonEmptyString(r.updatedAt)
  );
}

export type NoteBackupParseResult =
  | { ok: true; notes: DeveloperNote[] }
  | { ok: false; error: string };

export function validateNoteBackupObject(
  parsed: unknown,
): NoteBackupParseResult {
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1 || !Array.isArray(obj.notes)) {
    return {
      ok: false,
      error:
        'Unsupported backup format. Expected version 1 with a notes array.',
    };
  }

  const validated: DeveloperNote[] = [];
  for (let i = 0; i < obj.notes.length; i += 1) {
    const item = obj.notes[i];
    if (!isValidNoteRecord(item)) {
      return {
        ok: false,
        error: `Invalid note entry at index ${i}. Import aborted without modifying existing notes.`,
      };
    }
    validated.push({
      id: item.id,
      title: item.title,
      content: item.content,
      folder: item.folder,
      tags: [...item.tags],
      isPinned: item.isPinned,
      isFavorite: item.isFavorite,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }

  return { ok: true, notes: validated };
}

export function parseAndValidateNoteBackup(
  rawJson: string,
): NoteBackupParseResult {
  if (!rawJson.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  return validateNoteBackupObject(parsed);
}

/**
 * Coordinates per-note autosave revisions so older async completions
 * cannot overwrite newer edits or report stale "Saved" states.
 */
export class NoteAutosaveTracker {
  private readonly latestRevisionByNote = new Map<string, number>();

  nextRevision(noteId: string): number {
    const next = (this.latestRevisionByNote.get(noteId) ?? 0) + 1;
    this.latestRevisionByNote.set(noteId, next);
    return next;
  }

  isLatest(noteId: string, revision: number): boolean {
    return this.latestRevisionByNote.get(noteId) === revision;
  }
}

export function buildNotePatchFromDraft(draft: NoteDraft): NoteDraft {
  return {
    title: draft.title.trim() || 'Untitled Note',
    content: draft.content,
    folder: draft.folder.trim() || 'General',
    tags: draft.tags.map((t) => t.trim()).filter(Boolean),
    isPinned: draft.isPinned,
    isFavorite: draft.isFavorite,
  };
}
