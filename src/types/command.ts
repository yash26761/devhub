export type BuiltinCommandCategory =
  | 'Git'
  | 'npm'
  | 'Node.js'
  | 'Python'
  | 'PowerShell'
  | 'Linux'
  | 'Docker';

export type CommandCategory = BuiltinCommandCategory | 'Other';

export type CommandSource = 'builtin' | 'custom';

export interface BaseCommand {
  id: string;
  name: string;
  command: string;
  description: string;
  category: CommandCategory;
  tags: string[];
  example?: string;
  argumentsNote?: string;
}

export interface BuiltinCommand extends BaseCommand {
  source: 'builtin';
}

export interface CustomCommand extends BaseCommand {
  source: 'custom';
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DisplayCommand extends BaseCommand {
  source: CommandSource;
  isFavorite: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CommandDraft {
  name: string;
  command: string;
  description: string;
  category: CommandCategory;
  tags: string[];
  example?: string;
  argumentsNote?: string;
  isFavorite?: boolean;
}

export interface CommandFilter {
  query: string;
  category: string;
  favoritesOnly: boolean;
  sourceFilter: 'all' | 'builtin' | 'custom';
}

export interface CommandBackupPayload {
  version: 1;
  exportedAt: string;
  commands: CustomCommand[];
}
