export type PromptCategory =
  | 'Code Review'
  | 'Refactoring'
  | 'Bug Triage'
  | 'Test Generation'
  | 'Architecture Design'
  | 'Documentation'
  | 'Custom';

export interface BuiltinPrompt {
  id: string;
  title: string;
  category: PromptCategory;
  description: string;
  template: string;
  tags: string[];
  source: 'builtin';
}

export interface CustomPrompt {
  id: string;
  title: string;
  category: PromptCategory;
  description: string;
  template: string;
  tags: string[];
  isFavorite: boolean;
  source: 'custom';
  createdAt: string;
  updatedAt: string;
}

export interface DisplayPrompt {
  id: string;
  title: string;
  category: PromptCategory;
  description: string;
  template: string;
  tags: string[];
  isFavorite: boolean;
  source: 'builtin' | 'custom';
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomPromptDraft {
  title: string;
  category: PromptCategory;
  description: string;
  template: string;
  tags: string[];
  isFavorite?: boolean;
}

export interface AiRunbookNote {
  id: string;
  title: string;
  promptText: string;
  responseNotes: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AiRunbookNoteDraft {
  title: string;
  promptText: string;
  responseNotes: string;
  tags: string[];
}

export interface LocalProviderProfile {
  label: string;
  baseUrl: string;
  model: string;
}

export interface AiWorkspaceBackupPayload {
  version: 1;
  exportedAt: string;
  prompts: CustomPrompt[];
  notes: AiRunbookNote[];
}
