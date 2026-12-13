import { BUILTIN_PROMPT_IDS, PROMPT_CATEGORIES } from '../data/builtinPrompts.ts';
import type {
  AiRunbookNote,
  AiWorkspaceBackupPayload,
  CustomPrompt,
  DisplayPrompt,
  LocalProviderProfile,
} from '../types/aiWorkspace';
import { isSafeHttpUrl } from './markdown.ts';

export function extractPromptVariables(template: string): string[] {
  const regex = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
  const seen = new Set<string>();
  const variables: string[] = [];

  let match = regex.exec(template);
  while (match !== null) {
    const name = match[1]!;
    if (!seen.has(name)) {
      seen.add(name);
      variables.push(name);
    }
    match = regex.exec(template);
  }
  return variables;
}

export function renderPromptTemplate(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  return template.replace(
    /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g,
    (fullMatch, rawName: string) => {
      const value = values[rawName];
      if (value === undefined || value === '') {
        return fullMatch;
      }
      return value;
    },
  );
}

export function filterPrompts(
  prompts: readonly DisplayPrompt[],
  filter: {
    query: string;
    category: string;
    favoritesOnly: boolean;
    sourceFilter: 'all' | 'builtin' | 'custom';
  },
): DisplayPrompt[] {
  const q = filter.query.trim().toLowerCase();
  return [...prompts].filter((p) => {
    if (filter.sourceFilter !== 'all' && p.source !== filter.sourceFilter) {
      return false;
    }
    if (filter.favoritesOnly && !p.isFavorite) {
      return false;
    }
    if (filter.category !== 'all' && p.category !== filter.category) {
      return false;
    }
    if (!q) {
      return true;
    }
    return (
      p.title.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.template.toLowerCase().includes(q) ||
      p.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
}

export function filterAiNotes(
  notes: readonly AiRunbookNote[],
  query: string,
  tagFilter: string,
): AiRunbookNote[] {
  const q = query.trim().toLowerCase();
  return [...notes]
    .filter((note) => {
      if (
        tagFilter !== 'all' &&
        !note.tags.some((t) => t.toLowerCase() === tagFilter.toLowerCase())
      ) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        note.title.toLowerCase().includes(q) ||
        note.promptText.toLowerCase().includes(q) ||
        note.responseNotes.toLowerCase().includes(q) ||
        note.tags.some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function validateLocalProviderProfile(
  profile: LocalProviderProfile,
): { ok: true; profile: LocalProviderProfile } | { ok: false; error: string } {
  const label = profile.label.trim();
  const baseUrl = profile.baseUrl.trim();
  const model = profile.model.trim();

  if (baseUrl && !isSafeHttpUrl(baseUrl)) {
    return {
      ok: false,
      error: 'Endpoint URL must be a valid http:// or https:// URL.',
    };
  }

  return {
    ok: true,
    profile: { label, baseUrl, model },
  };
}

export function serializeAiWorkspaceBackup(
  prompts: readonly CustomPrompt[],
  notes: readonly AiRunbookNote[],
): string {
  const payload: AiWorkspaceBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    prompts: [...prompts],
    notes: [...notes],
  };
  return JSON.stringify(payload, null, 2);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isValidCustomPrompt(v: unknown): v is CustomPrompt {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    isNonEmptyString(r.id) &&
    !BUILTIN_PROMPT_IDS.has(r.id) &&
    isNonEmptyString(r.title) &&
    typeof r.category === 'string' &&
    (PROMPT_CATEGORIES as readonly string[]).includes(r.category) &&
    typeof r.description === 'string' &&
    isNonEmptyString(r.template) &&
    Array.isArray(r.tags) &&
    r.tags.every((t) => typeof t === 'string') &&
    typeof r.isFavorite === 'boolean' &&
    r.source === 'custom' &&
    isNonEmptyString(r.createdAt) &&
    isNonEmptyString(r.updatedAt)
  );
}

function isValidAiNote(v: unknown): v is AiRunbookNote {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    isNonEmptyString(r.id) &&
    isNonEmptyString(r.title) &&
    typeof r.promptText === 'string' &&
    typeof r.responseNotes === 'string' &&
    Array.isArray(r.tags) &&
    r.tags.every((t) => typeof t === 'string') &&
    isNonEmptyString(r.createdAt) &&
    isNonEmptyString(r.updatedAt)
  );
}

export type AiBackupParseResult =
  | { ok: true; payload: AiWorkspaceBackupPayload }
  | { ok: false; error: string };

export function validateAiWorkspaceBackupObject(
  parsed: unknown,
): AiBackupParseResult {
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (
    obj.version !== 1 ||
    !Array.isArray(obj.prompts) ||
    !Array.isArray(obj.notes)
  ) {
    return {
      ok: false,
      error:
        'Unsupported backup format. Expected version 1 with prompts and notes arrays.',
    };
  }

  const prompts: CustomPrompt[] = [];
  for (let i = 0; i < obj.prompts.length; i += 1) {
    const p = obj.prompts[i];
    if (!isValidCustomPrompt(p)) {
      return {
        ok: false,
        error: `Invalid custom prompt at index ${i}. Import aborted.`,
      };
    }
    prompts.push({
      id: p.id,
      title: p.title,
      category: p.category,
      description: p.description,
      template: p.template,
      tags: [...p.tags],
      isFavorite: p.isFavorite,
      source: 'custom',
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    });
  }

  const notes: AiRunbookNote[] = [];
  for (let i = 0; i < obj.notes.length; i += 1) {
    const n = obj.notes[i];
    if (!isValidAiNote(n)) {
      return {
        ok: false,
        error: `Invalid AI note at index ${i}. Import aborted.`,
      };
    }
    notes.push({
      id: n.id,
      title: n.title,
      promptText: n.promptText,
      responseNotes: n.responseNotes,
      tags: [...n.tags],
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
    });
  }

  return {
    ok: true,
    payload: {
      version: 1,
      exportedAt:
        typeof obj.exportedAt === 'string' && !Number.isNaN(Date.parse(obj.exportedAt))
          ? obj.exportedAt
          : new Date().toISOString(),
      prompts,
      notes,
    },
  };
}

export function parseAndValidateAiWorkspaceBackup(
  rawJson: string,
): AiBackupParseResult {
  if (!rawJson.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  return validateAiWorkspaceBackupObject(parsed);
}
