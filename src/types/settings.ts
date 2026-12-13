import type { NavItemId, ThemeMode } from './navigation';

export type DensityMode = 'comfortable' | 'compact';

export interface WorkspacePreferences {
  defaultModule: NavItemId;
  density: DensityMode;
}

export interface ModuleStorageCount {
  id: string;
  label: string;
  count: number;
  detail: string;
  error?: string;
}

export interface BackupModuleSummary {
  module: string;
  totalInBackup: number;
  willAdd: number;
  willSkip: number;
}

export interface ModuleRestoreOutcome {
  module: string;
  added: number;
  skipped: number;
  error?: string;
}

export interface UnifiedRestoreResult {
  outcomes: ModuleRestoreOutcome[];
  hasErrors: boolean;
}

export interface UnifiedWorkspaceBackup {
  version: 1;
  exportedAt: string;
  theme: ThemeMode;
  preferences: WorkspacePreferences;
  codeVault: {
    snippets: unknown[];
  };
  commandCenter: {
    commands: unknown[];
  };
  projectManager: {
    projects: unknown[];
    tasks: unknown[];
  };
  focusWorkspace: {
    tasks: unknown[];
    sessions: unknown[];
    goals: unknown[];
  };
  developerNotes: {
    notes: unknown[];
  };
  learningHub: {
    paths: unknown[];
    courses: unknown[];
    lessons: unknown[];
    studyLogs: unknown[];
    goals: unknown[];
    bookmarks: unknown[];
  };
  aiWorkspace: {
    prompts: unknown[];
    notes: unknown[];
  };
}
