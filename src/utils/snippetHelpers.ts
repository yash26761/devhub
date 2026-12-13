import type {
  CodeSnippet,
  SnippetBackupPayload,
  SnippetFilter,
} from '../types/snippet';

export const COMMON_LANGUAGES: readonly string[] = [
  'TypeScript',
  'JavaScript',
  'Python',
  'Rust',
  'Go',
  'SQL',
  'Bash',
  'HTML',
  'CSS',
  'JSON',
  'Other',
];

export const COMMON_CATEGORIES: readonly string[] = [
  'Utilities',
  'UI Components',
  'API & Networking',
  'Database',
  'CLI & Scripts',
  'Testing',
  'Configuration',
  'General',
];

export function parseTagsInput(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of raw.split(',')) {
    const cleaned = part.trim();
    if (cleaned && !seen.has(cleaned.toLowerCase())) {
      seen.add(cleaned.toLowerCase());
      tags.push(cleaned);
    }
  }
  return tags;
}

export function filterSnippets(
  snippets: readonly CodeSnippet[],
  filter: SnippetFilter,
): CodeSnippet[] {
  const query = filter.query.trim().toLowerCase();

  return [...snippets]
    .filter((snippet) => {
      if (filter.favoritesOnly && !snippet.isFavorite) {
        return false;
      }
      if (filter.language !== 'all' && snippet.language !== filter.language) {
        return false;
      }
      if (filter.category !== 'all' && snippet.category !== filter.category) {
        return false;
      }
      if (!query) {
        return true;
      }
      const inTitle = snippet.title.toLowerCase().includes(query);
      const inDescription = snippet.description.toLowerCase().includes(query);
      const inCode = snippet.code.toLowerCase().includes(query);
      const inTags = snippet.tags.some((tag) =>
        tag.toLowerCase().includes(query),
      );
      return inTitle || inDescription || inCode || inTags;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function serializeSnippetsBackup(
  snippets: readonly CodeSnippet[],
): string {
  const payload: SnippetBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    snippets: [...snippets],
  };
  return JSON.stringify(payload, null, 2);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidSnippetRecord(value: unknown): value is CodeSnippet {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    isNonEmptyString(record.id) &&
    isNonEmptyString(record.title) &&
    typeof record.description === 'string' &&
    isNonEmptyString(record.language) &&
    isNonEmptyString(record.code) &&
    isNonEmptyString(record.category) &&
    Array.isArray(record.tags) &&
    record.tags.every((tag) => typeof tag === 'string') &&
    typeof record.isFavorite === 'boolean' &&
    isNonEmptyString(record.createdAt) &&
    isNonEmptyString(record.updatedAt)
  );
}

export type BackupParseResult =
  | { ok: true; snippets: CodeSnippet[] }
  | { ok: false; error: string };

export function validateSnippetBackupObject(
  parsed: unknown,
): BackupParseResult {
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1 || !Array.isArray(obj.snippets)) {
    return {
      ok: false,
      error:
        'Unsupported backup format. Expected version 1 with a snippets array.',
    };
  }

  const validated: CodeSnippet[] = [];
  for (let i = 0; i < obj.snippets.length; i += 1) {
    const item = obj.snippets[i];
    if (!isValidSnippetRecord(item)) {
      return {
        ok: false,
        error: `Invalid snippet entry at index ${i}. Import aborted without modifying existing snippets.`,
      };
    }
    validated.push({
      id: item.id,
      title: item.title,
      description: item.description,
      language: item.language,
      code: item.code,
      category: item.category,
      tags: [...item.tags],
      isFavorite: item.isFavorite,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }

  return { ok: true, snippets: validated };
}

export function parseAndValidateSnippetBackup(
  rawJson: string,
): BackupParseResult {
  if (!rawJson.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  return validateSnippetBackupObject(parsed);
}
