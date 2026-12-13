import { BUILTIN_COMMAND_IDS } from '../data/builtinCommands.ts';
import { BUILTIN_PROMPT_IDS } from '../data/builtinPrompts.ts';
import { NAV_ITEMS } from '../data/navigation.ts';
import type { AiWorkspaceRepository } from '../repositories/aiWorkspaceRepository';
import type { CommandRepository } from '../repositories/commandRepository';
import type { FocusRepository } from '../repositories/focusRepository';
import type { LearningRepository } from '../repositories/learningRepository';
import type { NoteRepository } from '../repositories/noteRepository';
import type { ProjectRepository } from '../repositories/projectRepository';
import type { SnippetRepository } from '../repositories/snippetRepository';
import {
  runAtomicUnifiedRestore,
  UNIFIED_STORES,
  type UnifiedStoreName,
} from '../repositories/unifiedDb.ts';
import type {
  AiRunbookNote,
  CustomPrompt,
} from '../types/aiWorkspace';
import type { CustomCommand } from '../types/command';
import type {
  FocusDailyGoal,
  FocusSession,
  FocusTask,
} from '../types/focus';
import type { LearningBackupPayload } from '../types/learning';
import type { NavItemId, ThemeMode } from '../types/navigation';
import type { DeveloperNote } from '../types/note';
import type { Project, ProjectTask } from '../types/project';
import type {
  BackupModuleSummary,
  DensityMode,
  ModuleRestoreOutcome,
  ModuleStorageCount,
  UnifiedRestoreResult,
  WorkspacePreferences,
} from '../types/settings';
import type { CodeSnippet } from '../types/snippet';
import { validateAiWorkspaceBackupObject } from './aiWorkspaceHelpers.ts';
import { validateCommandBackupObject } from './commandHelpers.ts';
import { validateLearningBackupObject } from './learningHelpers.ts';
import { validateNoteBackupObject } from './noteHelpers.ts';
import { validateProjectBackupObject } from './projectHelpers.ts';
import { validateSnippetBackupObject } from './snippetHelpers.ts';

const VALID_NAV_IDS: ReadonlySet<string> = new Set(NAV_ITEMS.map((n) => n.id));
const PREFS_STORAGE_KEY = 'devhub-preferences';

export const DEFAULT_PREFERENCES: WorkspacePreferences = {
  defaultModule: 'dashboard',
  density: 'comfortable',
};

export function validateThemeMode(value: unknown): ThemeMode {
  return value === 'dark' ? 'dark' : 'light';
}

export function validatePreferences(raw: unknown): WorkspacePreferences {
  if (typeof raw !== 'object' || raw === null) {
    return DEFAULT_PREFERENCES;
  }
  const r = raw as Record<string, unknown>;
  const defaultModule: NavItemId =
    typeof r.defaultModule === 'string' && VALID_NAV_IDS.has(r.defaultModule)
      ? (r.defaultModule as NavItemId)
      : DEFAULT_PREFERENCES.defaultModule;
  const density: DensityMode =
    r.density === 'compact' || r.density === 'comfortable'
      ? r.density
      : DEFAULT_PREFERENCES.density;

  return { defaultModule, density };
}

export function loadWorkspacePreferences(): WorkspacePreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return validatePreferences(JSON.parse(raw));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveWorkspacePreferences(prefs: WorkspacePreferences): void {
  try {
    window.localStorage.setItem(
      PREFS_STORAGE_KEY,
      JSON.stringify(validatePreferences(prefs)),
    );
  } catch {
    // Ignore storage write errors.
  }
}

export interface AllWorkspaceRepositories {
  snippets: SnippetRepository;
  commands: CommandRepository;
  projects: ProjectRepository;
  focus: FocusRepository;
  notes: NoteRepository;
  learning: LearningRepository;
  ai: AiWorkspaceRepository;
}

export async function inspectWorkspaceStorage(
  repos: AllWorkspaceRepositories,
): Promise<ModuleStorageCount[]> {
  const [
    snippetsRes,
    commandsRes,
    projectsRes,
    tasksRes,
    focusTasksRes,
    focusSessionsRes,
    focusGoalsRes,
    notesRes,
    lPathsRes,
    lCoursesRes,
    lLessonsRes,
    lLogsRes,
    lBookmarksRes,
    aiPromptsRes,
    aiNotesRes,
  ] = await Promise.allSettled([
    repos.snippets.getAll(),
    repos.commands.getAll(),
    repos.projects.getAllProjects(),
    repos.projects.getAllTasks(),
    repos.focus.getTasks(),
    repos.focus.getSessions(),
    repos.focus.getGoals(),
    repos.notes.getAll(),
    repos.learning.getPaths(),
    repos.learning.getCourses(),
    repos.learning.getLessons(),
    repos.learning.getStudyLogs(),
    repos.learning.getBookmarks(),
    repos.ai.getPrompts(),
    repos.ai.getNotes(),
  ]);

  const counts: ModuleStorageCount[] = [];

  if (snippetsRes.status === 'fulfilled') {
    counts.push({
      id: 'code-vault',
      label: 'Code Vault',
      count: snippetsRes.value.length,
      detail: `${snippetsRes.value.length} snippet(s)`,
    });
  } else {
    counts.push({
      id: 'code-vault',
      label: 'Code Vault',
      count: 0,
      detail: 'Unavailable',
      error:
        snippetsRes.reason instanceof Error
          ? snippetsRes.reason.message
          : 'Failed to inspect Code Vault.',
    });
  }

  if (commandsRes.status === 'fulfilled') {
    counts.push({
      id: 'command-center',
      label: 'Command Center',
      count: commandsRes.value.length,
      detail: `${commandsRes.value.length} custom command(s)`,
    });
  } else {
    counts.push({
      id: 'command-center',
      label: 'Command Center',
      count: 0,
      detail: 'Unavailable',
      error:
        commandsRes.reason instanceof Error
          ? commandsRes.reason.message
          : 'Failed to inspect Command Center.',
    });
  }

  if (projectsRes.status === 'fulfilled' && tasksRes.status === 'fulfilled') {
    const total = projectsRes.value.length + tasksRes.value.length;
    counts.push({
      id: 'projects',
      label: 'Project Manager',
      count: total,
      detail: `${projectsRes.value.length} project(s), ${tasksRes.value.length} task(s)`,
    });
  } else {
    counts.push({
      id: 'projects',
      label: 'Project Manager',
      count: 0,
      detail: 'Unavailable',
      error: 'Failed to inspect Project Manager stores.',
    });
  }

  if (
    focusTasksRes.status === 'fulfilled' &&
    focusSessionsRes.status === 'fulfilled' &&
    focusGoalsRes.status === 'fulfilled'
  ) {
    const total =
      focusTasksRes.value.length +
      focusSessionsRes.value.length +
      focusGoalsRes.value.length;
    counts.push({
      id: 'focus',
      label: 'Focus Workspace',
      count: total,
      detail: `${focusTasksRes.value.length} task(s), ${focusSessionsRes.value.length} session(s), ${focusGoalsRes.value.length} goal(s)`,
    });
  } else {
    counts.push({
      id: 'focus',
      label: 'Focus Workspace',
      count: 0,
      detail: 'Unavailable',
      error: 'Failed to inspect Focus Workspace stores.',
    });
  }

  if (notesRes.status === 'fulfilled') {
    counts.push({
      id: 'notes',
      label: 'Developer Notes',
      count: notesRes.value.length,
      detail: `${notesRes.value.length} note(s)`,
    });
  } else {
    counts.push({
      id: 'notes',
      label: 'Developer Notes',
      count: 0,
      detail: 'Unavailable',
      error:
        notesRes.reason instanceof Error
          ? notesRes.reason.message
          : 'Failed to inspect Developer Notes.',
    });
  }

  if (
    lPathsRes.status === 'fulfilled' &&
    lCoursesRes.status === 'fulfilled' &&
    lLessonsRes.status === 'fulfilled' &&
    lLogsRes.status === 'fulfilled' &&
    lBookmarksRes.status === 'fulfilled'
  ) {
    const total =
      lPathsRes.value.length +
      lCoursesRes.value.length +
      lLessonsRes.value.length +
      lLogsRes.value.length +
      lBookmarksRes.value.length;
    counts.push({
      id: 'learning',
      label: 'Learning Hub',
      count: total,
      detail: `${lPathsRes.value.length} path(s), ${lCoursesRes.value.length} course(s), ${lLessonsRes.value.length} lesson(s), ${lBookmarksRes.value.length} bookmark(s)`,
    });
  } else {
    counts.push({
      id: 'learning',
      label: 'Learning Hub',
      count: 0,
      detail: 'Unavailable',
      error: 'Failed to inspect Learning Hub stores.',
    });
  }

  if (aiPromptsRes.status === 'fulfilled' && aiNotesRes.status === 'fulfilled') {
    const total = aiPromptsRes.value.length + aiNotesRes.value.length;
    counts.push({
      id: 'ai-workspace',
      label: 'AI Workspace',
      count: total,
      detail: `${aiPromptsRes.value.length} prompt(s), ${aiNotesRes.value.length} note(s)`,
    });
  } else {
    counts.push({
      id: 'ai-workspace',
      label: 'AI Workspace',
      count: 0,
      detail: 'Unavailable',
      error: 'Failed to inspect AI Workspace stores.',
    });
  }

  return counts;
}

export async function exportUnifiedWorkspaceBackup(
  repos: AllWorkspaceRepositories,
  theme: ThemeMode,
  preferences: WorkspacePreferences,
): Promise<string> {
  const [
    snippets,
    commands,
    projects,
    tasks,
    focusTasks,
    focusSessions,
    focusGoals,
    notes,
    lPaths,
    lCourses,
    lLessons,
    lStudyLogs,
    lGoals,
    lBookmarks,
    aiPrompts,
    aiNotes,
  ] = await Promise.all([
    repos.snippets.getAll(),
    repos.commands.getAll(),
    repos.projects.getAllProjects(),
    repos.projects.getAllTasks(),
    repos.focus.getTasks(),
    repos.focus.getSessions(),
    repos.focus.getGoals(),
    repos.notes.getAll(),
    repos.learning.getPaths(),
    repos.learning.getCourses(),
    repos.learning.getLessons(),
    repos.learning.getStudyLogs(),
    repos.learning.getGoals(),
    repos.learning.getBookmarks(),
    repos.ai.getPrompts(),
    repos.ai.getNotes(),
  ]);

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    theme: validateThemeMode(theme),
    preferences: validatePreferences(preferences),
    codeVault: { snippets },
    commandCenter: { commands },
    projectManager: { projects, tasks },
    focusWorkspace: {
      tasks: focusTasks,
      sessions: focusSessions,
      goals: focusGoals,
    },
    developerNotes: { notes },
    learningHub: {
      paths: lPaths,
      courses: lCourses,
      lessons: lLessons,
      studyLogs: lStudyLogs,
      goals: lGoals,
      bookmarks: lBookmarks,
    },
    aiWorkspace: {
      prompts: aiPrompts,
      notes: aiNotes,
    },
  };

  return JSON.stringify(payload, null, 2);
}

export interface ValidatedUnifiedBackup {
  version: 1;
  exportedAt: string;
  theme: ThemeMode;
  preferences: WorkspacePreferences;
  snippets: CodeSnippet[];
  commands: CustomCommand[];
  projects: Project[];
  tasks: ProjectTask[];
  focus: {
    tasks: FocusTask[];
    sessions: FocusSession[];
    goals: FocusDailyGoal[];
  };
  notes: DeveloperNote[];
  learning: LearningBackupPayload;
  ai: {
    prompts: CustomPrompt[];
    notes: AiRunbookNote[];
  };
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function validateFocusBackupSection(
  raw: unknown,
):
  | {
      ok: true;
      tasks: FocusTask[];
      sessions: FocusSession[];
      goals: FocusDailyGoal[];
    }
  | { ok: false; error: string } {
  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, error: 'Missing focusWorkspace section.' };
  }
  const obj = raw as Record<string, unknown>;
  if (
    !Array.isArray(obj.tasks) ||
    !Array.isArray(obj.sessions) ||
    !Array.isArray(obj.goals)
  ) {
    return {
      ok: false,
      error: 'focusWorkspace must contain tasks, sessions, and goals arrays.',
    };
  }

  const normalizedTasks: FocusTask[] = [];
  for (let i = 0; i < obj.tasks.length; i += 1) {
    const t = obj.tasks[i] as Record<string, unknown>;
    if (
      typeof t !== 'object' ||
      t === null ||
      !isNonEmptyString(t.id) ||
      !isNonEmptyString(t.title) ||
      typeof t.completed !== 'boolean' ||
      !isNonEmptyString(t.createdAt) ||
      !isNonEmptyString(t.updatedAt)
    ) {
      return { ok: false, error: `Invalid focus task at index ${i}.` };
    }
    normalizedTasks.push({
      id: t.id,
      title: t.title,
      completed: t.completed,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    });
  }

  const normalizedSessions: FocusSession[] = [];
  for (let i = 0; i < obj.sessions.length; i += 1) {
    const s = obj.sessions[i] as Record<string, unknown>;
    if (
      typeof s !== 'object' ||
      s === null ||
      !isNonEmptyString(s.id) ||
      !isNonEmptyString(s.timerRunId) ||
      (s.mode !== 'work' && s.mode !== 'break') ||
      typeof s.durationMinutes !== 'number' ||
      !Number.isFinite(s.durationMinutes) ||
      s.durationMinutes <= 0 ||
      !isNonEmptyString(s.completedAt) ||
      !isNonEmptyString(s.dateKey)
    ) {
      return { ok: false, error: `Invalid focus session at index ${i}.` };
    }
    normalizedSessions.push({
      id: s.id,
      timerRunId: s.timerRunId,
      mode: s.mode,
      durationMinutes: s.durationMinutes,
      taskId: typeof s.taskId === 'string' ? s.taskId : undefined,
      taskTitle: typeof s.taskTitle === 'string' ? s.taskTitle : undefined,
      completedAt: s.completedAt,
      dateKey: s.dateKey,
    });
  }

  const normalizedGoals: FocusDailyGoal[] = [];
  for (let i = 0; i < obj.goals.length; i += 1) {
    const g = obj.goals[i] as Record<string, unknown>;
    if (
      typeof g !== 'object' ||
      g === null ||
      !isNonEmptyString(g.id) ||
      typeof g.targetSessions !== 'number' ||
      !Number.isFinite(g.targetSessions) ||
      g.targetSessions < 1 ||
      g.targetSessions > 50 ||
      typeof g.targetMinutes !== 'number' ||
      !Number.isFinite(g.targetMinutes) ||
      g.targetMinutes < 5 ||
      g.targetMinutes > 1440 ||
      !isNonEmptyString(g.updatedAt)
    ) {
      return { ok: false, error: `Invalid focus goal at index ${i}.` };
    }
    normalizedGoals.push({
      id: g.id,
      targetSessions: Math.round(g.targetSessions),
      targetMinutes: Math.round(g.targetMinutes),
      updatedAt: g.updatedAt,
    });
  }

  return {
    ok: true,
    tasks: normalizedTasks,
    sessions: normalizedSessions,
    goals: normalizedGoals,
  };
}

export type UnifiedBackupParseResult =
  | { ok: true; data: ValidatedUnifiedBackup }
  | { ok: false; error: string };

export function parseAndValidateUnifiedBackup(
  rawJson: string,
): UnifiedBackupParseResult {
  if (!rawJson.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1) {
    return {
      ok: false,
      error: `Unsupported backup version "${String(obj.version)}". Expected version 1.`,
    };
  }

  if (obj.exportedAt !== undefined) {
    if (
      typeof obj.exportedAt !== 'string' ||
      Number.isNaN(Date.parse(obj.exportedAt))
    ) {
      return { ok: false, error: 'Invalid exportedAt timestamp.' };
    }
  }
  const exportedAt =
    typeof obj.exportedAt === 'string'
      ? obj.exportedAt
      : new Date().toISOString();

  // Validate Code Vault
  const cvObj = obj.codeVault as Record<string, unknown> | undefined;
  const cvRes = validateSnippetBackupObject({
    version: 1,
    exportedAt,
    snippets: cvObj?.snippets,
  });
  if (!cvRes.ok) {
    return { ok: false, error: `Code Vault: ${cvRes.error}` };
  }

  // Validate Command Center
  const ccObj = obj.commandCenter as Record<string, unknown> | undefined;
  const ccRes = validateCommandBackupObject({
    version: 1,
    exportedAt,
    commands: ccObj?.commands,
  });
  if (!ccRes.ok) {
    return { ok: false, error: `Command Center: ${ccRes.error}` };
  }

  // Validate Project Manager
  const pmObj = obj.projectManager as Record<string, unknown> | undefined;
  const pmRes = validateProjectBackupObject({
    version: 1,
    exportedAt,
    projects: pmObj?.projects,
    tasks: pmObj?.tasks,
  });
  if (!pmRes.ok) {
    return { ok: false, error: `Project Manager: ${pmRes.error}` };
  }

  // Validate Focus Workspace
  const focusRes = validateFocusBackupSection(obj.focusWorkspace);
  if (!focusRes.ok) {
    return { ok: false, error: `Focus Workspace: ${focusRes.error}` };
  }

  // Validate Developer Notes
  const dnObj = obj.developerNotes as Record<string, unknown> | undefined;
  const dnRes = validateNoteBackupObject({
    version: 1,
    exportedAt,
    notes: dnObj?.notes,
  });
  if (!dnRes.ok) {
    return { ok: false, error: `Developer Notes: ${dnRes.error}` };
  }

  // Validate Learning Hub
  const lhObj = obj.learningHub as Record<string, unknown> | undefined;
  const lhRes = validateLearningBackupObject({
    version: 1,
    exportedAt,
    paths: lhObj?.paths,
    courses: lhObj?.courses,
    lessons: lhObj?.lessons,
    studyLogs: lhObj?.studyLogs,
    goals: lhObj?.goals,
    bookmarks: lhObj?.bookmarks,
  });
  if (!lhRes.ok) {
    return { ok: false, error: `Learning Hub: ${lhRes.error}` };
  }

  // Validate AI Workspace
  const aiObj = obj.aiWorkspace as Record<string, unknown> | undefined;
  const aiRes = validateAiWorkspaceBackupObject({
    version: 1,
    exportedAt,
    prompts: aiObj?.prompts,
    notes: aiObj?.notes,
  });
  if (!aiRes.ok) {
    return { ok: false, error: `AI Workspace: ${aiRes.error}` };
  }

  return {
    ok: true,
    data: {
      version: 1,
      exportedAt,
      theme: validateThemeMode(obj.theme),
      preferences: validatePreferences(obj.preferences),
      snippets: cvRes.snippets,
      commands: ccRes.commands,
      projects: pmRes.projects,
      tasks: pmRes.tasks,
      focus: {
        tasks: focusRes.tasks,
        sessions: focusRes.sessions,
        goals: focusRes.goals,
      },
      notes: dnRes.notes,
      learning: lhRes.payload,
      ai: {
        prompts: aiRes.payload.prompts,
        notes: aiRes.payload.notes,
      },
    },
  };
}

function countAddsAndSkips(
  incomingIds: readonly string[],
  existingIds: ReadonlySet<string>,
): { willAdd: number; willSkip: number } {
  let willAdd = 0;
  let willSkip = 0;
  const seen = new Set(existingIds);
  for (const id of incomingIds) {
    if (seen.has(id)) {
      willSkip += 1;
    } else {
      seen.add(id);
      willAdd += 1;
    }
  }
  return { willAdd, willSkip };
}

export async function computeBackupPreflight(
  backup: ValidatedUnifiedBackup,
  repos: AllWorkspaceRepositories,
): Promise<BackupModuleSummary[]> {
  const [
    exSnippets,
    exCommands,
    exProjects,
    exTasks,
    exFocusTasks,
    exFocusSessions,
    exFocusGoals,
    exNotes,
    exLPaths,
    exLCourses,
    exLLessons,
    exLLogs,
    exLGoals,
    exLBookmarks,
    exAiPrompts,
    exAiNotes,
  ] = await Promise.all([
    repos.snippets.getAll(),
    repos.commands.getAll(),
    repos.projects.getAllProjects(),
    repos.projects.getAllTasks(),
    repos.focus.getTasks(),
    repos.focus.getSessions(),
    repos.focus.getGoals(),
    repos.notes.getAll(),
    repos.learning.getPaths(),
    repos.learning.getCourses(),
    repos.learning.getLessons(),
    repos.learning.getStudyLogs(),
    repos.learning.getGoals(),
    repos.learning.getBookmarks(),
    repos.ai.getPrompts(),
    repos.ai.getNotes(),
  ]);

  const cv = countAddsAndSkips(
    backup.snippets.map((s) => s.id),
    new Set(exSnippets.map((s) => s.id)),
  );
  const cc = countAddsAndSkips(
    backup.commands.map((c) => c.id),
    new Set([...BUILTIN_COMMAND_IDS, ...exCommands.map((c) => c.id)]),
  );
  const pmProj = countAddsAndSkips(
    backup.projects.map((p) => p.id),
    new Set(exProjects.map((p) => p.id)),
  );
  const pmTask = countAddsAndSkips(
    backup.tasks.map((t) => t.id),
    new Set(exTasks.map((t) => t.id)),
  );
  const focusCount = countAddsAndSkips(
    [
      ...backup.focus.tasks.map((t) => t.id),
      ...backup.focus.sessions.map((s) => s.id),
      ...backup.focus.goals.map((g) => g.id),
    ],
    new Set([
      ...exFocusTasks.map((t) => t.id),
      ...exFocusSessions.map((s) => s.id),
      ...exFocusGoals.map((g) => g.id),
    ]),
  );
  const dn = countAddsAndSkips(
    backup.notes.map((n) => n.id),
    new Set(exNotes.map((n) => n.id)),
  );
  const lh = countAddsAndSkips(
    [
      ...backup.learning.paths.map((p) => p.id),
      ...backup.learning.courses.map((c) => c.id),
      ...backup.learning.lessons.map((l) => l.id),
      ...backup.learning.studyLogs.map((s) => s.id),
      ...backup.learning.goals.map((g) => g.id),
      ...backup.learning.bookmarks.map((b) => b.id),
    ],
    new Set([
      ...exLPaths.map((p) => p.id),
      ...exLCourses.map((c) => c.id),
      ...exLLessons.map((l) => l.id),
      ...exLLogs.map((s) => s.id),
      ...exLGoals.map((g) => g.id),
      ...exLBookmarks.map((b) => b.id),
    ]),
  );
  const ai = countAddsAndSkips(
    [
      ...backup.ai.prompts.map((p) => p.id),
      ...backup.ai.notes.map((n) => n.id),
    ],
    new Set([
      ...BUILTIN_PROMPT_IDS,
      ...exAiPrompts.map((p) => p.id),
      ...exAiNotes.map((n) => n.id),
    ]),
  );

  return [
    {
      module: 'Code Vault',
      totalInBackup: backup.snippets.length,
      ...cv,
    },
    {
      module: 'Command Center',
      totalInBackup: backup.commands.length,
      ...cc,
    },
    {
      module: 'Project Manager',
      totalInBackup: backup.projects.length + backup.tasks.length,
      willAdd: pmProj.willAdd + pmTask.willAdd,
      willSkip: pmProj.willSkip + pmTask.willSkip,
    },
    {
      module: 'Focus Workspace',
      totalInBackup:
        backup.focus.tasks.length +
        backup.focus.sessions.length +
        backup.focus.goals.length,
      ...focusCount,
    },
    {
      module: 'Developer Notes',
      totalInBackup: backup.notes.length,
      ...dn,
    },
    {
      module: 'Learning Hub',
      totalInBackup:
        backup.learning.paths.length +
        backup.learning.courses.length +
        backup.learning.lessons.length +
        backup.learning.studyLogs.length +
        backup.learning.goals.length +
        backup.learning.bookmarks.length,
      ...lh,
    },
    {
      module: 'AI Workspace',
      totalInBackup: backup.ai.prompts.length + backup.ai.notes.length,
      ...ai,
    },
  ];
}

export async function executeUnifiedRestore(
  backup: ValidatedUnifiedBackup,
  repos: AllWorkspaceRepositories,
  useAtomicUnifiedDb = typeof indexedDB !== 'undefined',
): Promise<UnifiedRestoreResult> {
  if (useAtomicUnifiedDb) {
    const summary = await runAtomicUnifiedRestore([
      { storeName: UNIFIED_STORES.snippets, records: backup.snippets },
      {
        storeName: UNIFIED_STORES.commands,
        records: backup.commands,
        reservedIds: BUILTIN_COMMAND_IDS,
      },
      { storeName: UNIFIED_STORES.projects, records: backup.projects },
      {
        storeName: UNIFIED_STORES.tasks,
        records: backup.tasks,
        parentRefs: [
          { field: 'projectId', parentStore: UNIFIED_STORES.projects },
        ],
      },
      { storeName: UNIFIED_STORES.focusTasks, records: backup.focus.tasks },
      {
        storeName: UNIFIED_STORES.focusSessions,
        records: backup.focus.sessions,
      },
      { storeName: UNIFIED_STORES.focusGoals, records: backup.focus.goals },
      { storeName: UNIFIED_STORES.notes, records: backup.notes },
      {
        storeName: UNIFIED_STORES.learningPaths,
        records: backup.learning.paths,
      },
      {
        storeName: UNIFIED_STORES.learningCourses,
        records: backup.learning.courses,
        parentRefs: [
          {
            field: 'pathId',
            parentStore: UNIFIED_STORES.learningPaths,
            optional: true,
          },
        ],
      },
      {
        storeName: UNIFIED_STORES.learningLessons,
        records: backup.learning.lessons,
        parentRefs: [
          { field: 'courseId', parentStore: UNIFIED_STORES.learningCourses },
        ],
      },
      {
        storeName: UNIFIED_STORES.learningStudyLogs,
        records: backup.learning.studyLogs,
        parentRefs: [
          {
            field: 'courseId',
            parentStore: UNIFIED_STORES.learningCourses,
            optional: true,
          },
          {
            field: 'lessonId',
            parentStore: UNIFIED_STORES.learningLessons,
            optional: true,
          },
        ],
      },
      {
        storeName: UNIFIED_STORES.learningGoals,
        records: backup.learning.goals,
      },
      {
        storeName: UNIFIED_STORES.learningBookmarks,
        records: backup.learning.bookmarks,
      },
      {
        storeName: UNIFIED_STORES.aiPrompts,
        records: backup.ai.prompts,
        reservedIds: BUILTIN_PROMPT_IDS,
      },
      { storeName: UNIFIED_STORES.aiNotes, records: backup.ai.notes },
    ]);

    const get = (name: UnifiedStoreName) =>
      summary.get(name) ?? { added: 0, skipped: 0 };

    const outcomes: ModuleRestoreOutcome[] = [
      {
        module: 'Code Vault',
        added: get(UNIFIED_STORES.snippets).added,
        skipped: get(UNIFIED_STORES.snippets).skipped,
      },
      {
        module: 'Command Center',
        added: get(UNIFIED_STORES.commands).added,
        skipped: get(UNIFIED_STORES.commands).skipped,
      },
      {
        module: 'Project Manager',
        added:
          get(UNIFIED_STORES.projects).added + get(UNIFIED_STORES.tasks).added,
        skipped:
          get(UNIFIED_STORES.projects).skipped +
          get(UNIFIED_STORES.tasks).skipped,
      },
      {
        module: 'Focus Workspace',
        added:
          get(UNIFIED_STORES.focusTasks).added +
          get(UNIFIED_STORES.focusSessions).added +
          get(UNIFIED_STORES.focusGoals).added,
        skipped:
          get(UNIFIED_STORES.focusTasks).skipped +
          get(UNIFIED_STORES.focusSessions).skipped +
          get(UNIFIED_STORES.focusGoals).skipped,
      },
      {
        module: 'Developer Notes',
        added: get(UNIFIED_STORES.notes).added,
        skipped: get(UNIFIED_STORES.notes).skipped,
      },
      {
        module: 'Learning Hub',
        added:
          get(UNIFIED_STORES.learningPaths).added +
          get(UNIFIED_STORES.learningCourses).added +
          get(UNIFIED_STORES.learningLessons).added +
          get(UNIFIED_STORES.learningStudyLogs).added +
          get(UNIFIED_STORES.learningGoals).added +
          get(UNIFIED_STORES.learningBookmarks).added,
        skipped:
          get(UNIFIED_STORES.learningPaths).skipped +
          get(UNIFIED_STORES.learningCourses).skipped +
          get(UNIFIED_STORES.learningLessons).skipped +
          get(UNIFIED_STORES.learningStudyLogs).skipped +
          get(UNIFIED_STORES.learningGoals).skipped +
          get(UNIFIED_STORES.learningBookmarks).skipped,
      },
      {
        module: 'AI Workspace',
        added:
          get(UNIFIED_STORES.aiPrompts).added +
          get(UNIFIED_STORES.aiNotes).added,
        skipped:
          get(UNIFIED_STORES.aiPrompts).skipped +
          get(UNIFIED_STORES.aiNotes).skipped,
      },
    ];

    return { outcomes, hasErrors: false };
  }

  // Fallback atomic rollback for in-memory repositories (used in unit tests):
  // If any repository import throws, roll back all newly added IDs so no partial restore persists.
  const rollbackActions: Array<() => Promise<void>> = [];
  const outcomes: ModuleRestoreOutcome[] = [];

  try {
    const cv = await repos.snippets.importMany(backup.snippets);
    for (const s of cv.added) {
      rollbackActions.push(() => repos.snippets.remove(s.id));
    }
    outcomes.push({
      module: 'Code Vault',
      added: cv.added.length,
      skipped: cv.skippedCount,
    });

    const cc = await repos.commands.importMany(backup.commands);
    for (const c of cc.added) {
      rollbackActions.push(() => repos.commands.remove(c.id));
    }
    outcomes.push({
      module: 'Command Center',
      added: cc.added.length,
      skipped: cc.skippedCount,
    });

    const pm = await repos.projects.importBackup(backup.projects, backup.tasks);
    for (const t of pm.addedTasks) {
      rollbackActions.push(() => repos.projects.deleteTask(t.id));
    }
    for (const p of pm.addedProjects) {
      rollbackActions.push(async () => {
        await repos.projects.deleteProject(p.id);
      });
    }
    outcomes.push({
      module: 'Project Manager',
      added: pm.addedProjects.length + pm.addedTasks.length,
      skipped: pm.skippedProjects + pm.skippedTasks,
    });

    const fc = await repos.focus.importBackup(backup.focus);
    if (repos.focus.rollbackImport) {
      const rollbackFocus = repos.focus.rollbackImport.bind(repos.focus);
      rollbackActions.push(() =>
        rollbackFocus({
          taskIds: fc.addedTaskIds,
          sessionIds: fc.addedSessionIds,
          goalIds: fc.addedGoalIds,
        }),
      );
    }
    outcomes.push({
      module: 'Focus Workspace',
      added: fc.addedCount,
      skipped: fc.skippedCount,
    });

    const dn = await repos.notes.importMany(backup.notes);
    for (const n of dn.added) {
      rollbackActions.push(() => repos.notes.remove(n.id));
    }
    outcomes.push({
      module: 'Developer Notes',
      added: dn.added.length,
      skipped: dn.skippedCount,
    });

    const lh = await repos.learning.importBackup(backup.learning);
    if (lh.addedIds && repos.learning.rollbackImport) {
      const addedLearningIds = lh.addedIds;
      const rollbackLearning =
        repos.learning.rollbackImport.bind(repos.learning);
      rollbackActions.push(() => rollbackLearning(addedLearningIds));
    }
    outcomes.push({
      module: 'Learning Hub',
      added: lh.addedCount,
      skipped: lh.skippedCount,
    });

    const ai = await repos.ai.importBackup({
      version: 1,
      exportedAt: backup.exportedAt,
      prompts: backup.ai.prompts,
      notes: backup.ai.notes,
    });
    for (const p of ai.addedPrompts) {
      rollbackActions.push(() => repos.ai.deletePrompt(p.id));
    }
    for (const n of ai.addedNotes) {
      rollbackActions.push(() => repos.ai.deleteNote(n.id));
    }
    outcomes.push({
      module: 'AI Workspace',
      added: ai.addedPrompts.length + ai.addedNotes.length,
      skipped: ai.skippedPrompts + ai.skippedNotes,
    });

    return { outcomes, hasErrors: false };
  } catch (err) {
    for (const undo of rollbackActions.reverse()) {
      await undo();
    }
    throw err;
  }
}
