import { BUILTIN_COMMAND_IDS } from '../data/builtinCommands.ts';
import type {
  CommandBackupPayload,
  CommandFilter,
  CustomCommand,
  DisplayCommand,
} from '../types/command';

export function filterCommands(
  commands: readonly DisplayCommand[],
  filter: CommandFilter,
): DisplayCommand[] {
  const query = filter.query.trim().toLowerCase();

  return [...commands].filter((cmd) => {
    if (filter.sourceFilter !== 'all' && cmd.source !== filter.sourceFilter) {
      return false;
    }
    if (filter.favoritesOnly && !cmd.isFavorite) {
      return false;
    }
    if (filter.category !== 'all' && cmd.category !== filter.category) {
      return false;
    }
    if (!query) {
      return true;
    }

    const inName = cmd.name.toLowerCase().includes(query);
    const inSyntax = cmd.command.toLowerCase().includes(query);
    const inDescription = cmd.description.toLowerCase().includes(query);
    const inTags = cmd.tags.some((tag) => tag.toLowerCase().includes(query));
    const inExample = cmd.example?.toLowerCase().includes(query) ?? false;

    return inName || inSyntax || inDescription || inTags || inExample;
  });
}

export function serializeCommandsBackup(
  commands: readonly CustomCommand[],
): string {
  const payload: CommandBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    commands: [...commands],
  };
  return JSON.stringify(payload, null, 2);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string';
}

function isValidCustomCommandRecord(value: unknown): value is CustomCommand {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    isNonEmptyString(record.id) &&
    !BUILTIN_COMMAND_IDS.has(record.id) &&
    isNonEmptyString(record.name) &&
    isNonEmptyString(record.command) &&
    typeof record.description === 'string' &&
    isNonEmptyString(record.category) &&
    Array.isArray(record.tags) &&
    record.tags.every((tag) => typeof tag === 'string') &&
    isOptionalString(record.example) &&
    isOptionalString(record.argumentsNote) &&
    record.source === 'custom' &&
    typeof record.isFavorite === 'boolean' &&
    isNonEmptyString(record.createdAt) &&
    isNonEmptyString(record.updatedAt)
  );
}

export type CommandBackupParseResult =
  | { ok: true; commands: CustomCommand[] }
  | { ok: false; error: string };

export function validateCommandBackupObject(
  parsed: unknown,
): CommandBackupParseResult {
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1 || !Array.isArray(obj.commands)) {
    return {
      ok: false,
      error:
        'Unsupported backup format. Expected version 1 with a commands array.',
    };
  }

  const validated: CustomCommand[] = [];
  for (let i = 0; i < obj.commands.length; i += 1) {
    const item = obj.commands[i];
    if (!isValidCustomCommandRecord(item)) {
      return {
        ok: false,
        error: `Invalid command entry at index ${i}. Import aborted without modifying existing commands.`,
      };
    }
    validated.push({
      id: item.id,
      name: item.name,
      command: item.command,
      description: item.description,
      category: item.category,
      tags: [...item.tags],
      example: item.example,
      argumentsNote: item.argumentsNote,
      source: 'custom',
      isFavorite: item.isFavorite,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }

  return { ok: true, commands: validated };
}

export function parseAndValidateCommandBackup(
  rawJson: string,
): CommandBackupParseResult {
  if (!rawJson.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  return validateCommandBackupObject(parsed);
}
