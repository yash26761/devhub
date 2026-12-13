import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemoryAiWorkspaceRepository } from '../src/repositories/aiWorkspaceRepository.ts';
import { InMemoryCommandRepository } from '../src/repositories/commandRepository.ts';
import { InMemoryFocusRepository } from '../src/repositories/focusRepository.ts';
import { InMemoryLearningRepository } from '../src/repositories/learningRepository.ts';
import { InMemoryNoteRepository } from '../src/repositories/noteRepository.ts';
import { InMemoryProjectRepository } from '../src/repositories/projectRepository.ts';
import { InMemorySnippetRepository } from '../src/repositories/snippetRepository.ts';
import {
  LEGACY_DB_MAPPING,
  UNIFIED_STORES,
} from '../src/repositories/unifiedDb.ts';
import {
  MAX_BACKUP_FILE_BYTES,
  readJsonFileWithLimit,
} from '../src/utils/fileHelpers.ts';
import {
  computeBackupPreflight,
  DEFAULT_PREFERENCES,
  executeUnifiedRestore,
  exportUnifiedWorkspaceBackup,
  inspectWorkspaceStorage,
  parseAndValidateUnifiedBackup,
  validatePreferences,
  validateThemeMode,
  type AllWorkspaceRepositories,
} from '../src/utils/workspaceBackup.ts';

function createMemoryRepos(): AllWorkspaceRepositories {
  return {
    snippets: new InMemorySnippetRepository(),
    commands: new InMemoryCommandRepository(),
    projects: new InMemoryProjectRepository(),
    focus: new InMemoryFocusRepository(),
    notes: new InMemoryNoteRepository(),
    learning: new InMemoryLearningRepository(),
    ai: new InMemoryAiWorkspaceRepository(),
  };
}

test('Theme and preference validation preserves safe defaults on invalid input', () => {
  assert.equal(validateThemeMode('dark'), 'dark');
  assert.equal(validateThemeMode('invalid'), 'light');

  assert.deepEqual(validatePreferences(null), DEFAULT_PREFERENCES);
  assert.deepEqual(
    validatePreferences({
      defaultModule: 'non-existent',
      density: 'huge',
    }),
    DEFAULT_PREFERENCES,
  );
  assert.deepEqual(
    validatePreferences({
      defaultModule: 'notes',
      density: 'compact',
    }),
    { defaultModule: 'notes', density: 'compact' },
  );
});

test('Storage inspector aggregates actual counts across all 7 modules and reports errors', async () => {
  const repos = createMemoryRepos();
  await repos.snippets.create({
    title: 'S1',
    description: '',
    language: 'TypeScript',
    code: 'const a = 1;',
    category: 'Utilities',
    tags: [],
  });
  await repos.notes.create({
    title: 'N1',
    content: 'Hello',
    folder: 'General',
    tags: [],
  });

  const counts = await inspectWorkspaceStorage(repos);
  assert.equal(counts.length, 7);
  assert.equal(counts.find((c) => c.id === 'code-vault')?.count, 1);
  assert.equal(counts.find((c) => c.id === 'notes')?.count, 1);
  assert.equal(counts.find((c) => c.id === 'projects')?.count, 0);

  // Error isolation
  const brokenRepos: AllWorkspaceRepositories = {
    ...repos,
    snippets: {
      ...repos.snippets,
      getAll: async () => {
        throw new Error('Snippet store offline');
      },
    },
  };
  const brokenCounts = await inspectWorkspaceStorage(brokenRepos);
  assert.match(
    brokenCounts.find((c) => c.id === 'code-vault')?.error ?? '',
    /Snippet store offline/,
  );
  assert.equal(brokenCounts.find((c) => c.id === 'notes')?.count, 1);
});

test('Unified backup export includes all 7 modules and restores cleanly without overwriting', async () => {
  const source = createMemoryRepos();
  await source.snippets.create({
    title: 'Snippet',
    description: '',
    language: 'TypeScript',
    code: 'const x = 1;',
    category: 'Utilities',
    tags: [],
  });
  await source.commands.create({
    name: 'Cmd',
    command: 'echo hi',
    description: '',
    category: 'Linux',
    tags: [],
  });
  const proj = await source.projects.createProject({
    title: 'Proj',
    description: '',
    status: 'Active',
    tags: [],
  });
  await source.projects.createTask({
    projectId: proj.id,
    title: 'Task',
    description: '',
    priority: 'High',
    status: 'Todo',
  });
  await source.focus.createTask('Focus Task');
  await source.notes.create({
    title: 'Note',
    content: '# Hi',
    folder: 'General',
    tags: [],
  });
  const lp = await source.learning.createPath({
    title: 'Path',
    topic: 'TS',
    description: '',
  });
  await source.learning.createCourse({
    pathId: lp.id,
    title: 'Course',
    description: '',
    tags: [],
  });
  await source.ai.createPrompt({
    title: 'Prompt',
    category: 'Custom',
    description: '',
    template: 'Hi {{name}}',
    tags: [],
  });

  const json = await exportUnifiedWorkspaceBackup(source, 'dark', {
    defaultModule: 'projects',
    density: 'compact',
  });

  const parsed = parseAndValidateUnifiedBackup(json);
  assert.equal(parsed.ok, true, parsed.ok ? '' : parsed.error);
  if (!parsed.ok) return;

  assert.equal(parsed.data.theme, 'dark');
  assert.equal(parsed.data.preferences.defaultModule, 'projects');

  // Restore into fresh target
  const target = createMemoryRepos();
  const preflight1 = await computeBackupPreflight(parsed.data, target);
  assert.equal(preflight1.every((m) => m.willAdd >= 1 && m.willSkip === 0), true);

  const restore1 = await executeUnifiedRestore(parsed.data, target);
  assert.equal(restore1.hasErrors, false);
  assert.equal((await target.snippets.getAll()).length, 1);
  assert.equal((await target.projects.getAllProjects()).length, 1);

  // Re-running preflight and restore on target should skip existing IDs
  const preflight2 = await computeBackupPreflight(parsed.data, target);
  assert.equal(preflight2.every((m) => m.willAdd === 0 && m.willSkip >= 1), true);

  const restore2 = await executeUnifiedRestore(parsed.data, target);
  assert.equal(restore2.hasErrors, false);
  assert.equal(
    restore2.outcomes.every((o) => o.added === 0 && o.skipped >= 1),
    true,
  );
});

test('Backup validation rejects unsupported versions and referential integrity violations', async () => {
  assert.equal(parseAndValidateUnifiedBackup('').ok, false);
  assert.equal(parseAndValidateUnifiedBackup('{bad').ok, false);
  assert.equal(
    parseAndValidateUnifiedBackup(JSON.stringify({ version: 99 })).ok,
    false,
  );

  // Valid export with an orphaned task injected
  const source = createMemoryRepos();
  const json = await exportUnifiedWorkspaceBackup(
    source,
    'light',
    DEFAULT_PREFERENCES,
  );
  const raw = JSON.parse(json) as Record<string, unknown>;
  (raw.projectManager as Record<string, unknown>).tasks = [
    {
      id: 'task-orphan',
      projectId: 'missing-proj',
      title: 'Orphan',
      description: '',
      priority: 'Low',
      status: 'Todo',
      createdAt: '2026-12-13T00:00:00Z',
      updatedAt: '2026-12-13T00:00:00Z',
    },
  ];
  assert.equal(parseAndValidateUnifiedBackup(JSON.stringify(raw)).ok, false);
});

test('Unified restore rolls back atomically on mid-restore failure (no partial writes)', async () => {
  const source = createMemoryRepos();
  await source.snippets.create({
    title: 'S1',
    description: '',
    language: 'TypeScript',
    code: '1',
    category: 'Utilities',
    tags: [],
  });
  await source.commands.create({
    name: 'Cmd1',
    command: 'echo ok',
    description: '',
    category: 'Linux',
    tags: [],
  });
  const json = await exportUnifiedWorkspaceBackup(
    source,
    'light',
    DEFAULT_PREFERENCES,
  );
  const parsed = parseAndValidateUnifiedBackup(json);
  assert.equal(parsed.ok, true, parsed.ok ? '' : parsed.error);
  if (!parsed.ok) return;

  const target = createMemoryRepos();
  const partiallyBroken: AllWorkspaceRepositories = {
    ...target,
    notes: {
      ...target.notes,
      importMany: async () => {
        throw new Error('Simulated transaction abort in Notes store');
      },
    },
  };

  await assert.rejects(
    () => executeUnifiedRestore(parsed.data, partiallyBroken, false),
    /Simulated transaction abort/,
  );

  // Verify Code Vault and Command Center were rolled back so zero partial records remain
  assert.equal((await target.snippets.getAll()).length, 0);
  assert.equal((await target.commands.getAll()).length, 0);
});

test('Legacy database mapping covers all 16 module object stores cleanly', () => {
  assert.equal(LEGACY_DB_MAPPING.length, 16);
  const targets = new Set(LEGACY_DB_MAPPING.map((m) => m.targetStoreName));
  assert.equal(targets.size, 16);
  assert.equal(targets.has(UNIFIED_STORES.snippets), true);
  assert.equal(targets.has(UNIFIED_STORES.aiNotes), true);
});

test('Unified restore rolls back Focus and Learning records atomically on failure', async () => {
  const source = createMemoryRepos();
  await source.focus.createTask('Focus rollback task');
  await source.focus.saveGoal('2026-12-01', 4, 100);
  const path = await source.learning.createPath({
    title: 'Systems Path',
    description: '',
    topic: 'Systems',
  });
  await source.learning.createBookmark({
    title: 'MDN',
    url: 'https://developer.mozilla.org',
    description: 'Docs',
    tags: ['web'],
  });

  const json = await exportUnifiedWorkspaceBackup(
    source,
    'light',
    DEFAULT_PREFERENCES,
  );
  const parsed = parseAndValidateUnifiedBackup(json);
  assert.equal(parsed.ok, true, parsed.ok ? '' : parsed.error);
  if (!parsed.ok) return;

  const target = createMemoryRepos();
  const brokenAi: AllWorkspaceRepositories = {
    ...target,
    ai: {
      ...target.ai,
      importBackup: async () => {
        throw new Error('Simulated AI store failure');
      },
    },
  };

  await assert.rejects(
    () => executeUnifiedRestore(parsed.data, brokenAi, false),
    /Simulated AI store failure/,
  );

  assert.equal((await target.focus.getTasks()).length, 0);
  assert.equal((await target.focus.getGoals()).length, 0);
  assert.equal((await target.learning.getPaths()).length, 0);
  assert.equal((await target.learning.getBookmarks()).length, 0);
  assert.equal(path.title, 'Systems Path');
});

test('Backup validation strips unexpected properties, validates exportedAt, and enforces Focus goal bounds', async () => {
  const source = createMemoryRepos();
  await source.snippets.create({
    title: 'Clean',
    description: 'Desc',
    language: 'TypeScript',
    code: 'const x = 1;',
    category: 'Utilities',
    tags: ['ts'],
  });
  const raw = JSON.parse(
    await exportUnifiedWorkspaceBackup(source, 'light', DEFAULT_PREFERENCES),
  ) as Record<string, unknown>;

  const codeVault = raw.codeVault as {
    snippets: Array<Record<string, unknown>>;
  };
  codeVault.snippets[0] = {
    ...codeVault.snippets[0],
    unexpectedField: 'should-be-stripped',
  };

  const validated = parseAndValidateUnifiedBackup(JSON.stringify(raw));
  assert.equal(validated.ok, true, validated.ok ? '' : validated.error);
  if (!validated.ok) return;
  assert.equal(
    'unexpectedField' in validated.data.snippets[0]!,
    false,
  );

  // Invalid exportedAt timestamp should be rejected
  const badDateRaw = { ...raw, exportedAt: 'not-a-date' };
  const badDateResult = parseAndValidateUnifiedBackup(JSON.stringify(badDateRaw));
  assert.equal(badDateResult.ok, false);

  // Out-of-bounds Focus goal should be rejected
  const badFocusRaw = structuredClone(raw) as Record<string, unknown>;
  badFocusRaw.focusWorkspace = {
    tasks: [],
    sessions: [],
    goals: [
      {
        id: '2026-12-01',
        targetSessions: 9999,
        targetMinutes: 100,
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ],
  };
  const badFocusResult = parseAndValidateUnifiedBackup(
    JSON.stringify(badFocusRaw),
  );
  assert.equal(badFocusResult.ok, false);
});

test('readJsonFileWithLimit rejects oversized files before reading', async () => {
  let textCalled = false;
  const fakeLargeFile = {
    size: MAX_BACKUP_FILE_BYTES + 1,
    text: async () => {
      textCalled = true;
      return '{}';
    },
  };
  await assert.rejects(
    () => readJsonFileWithLimit(fakeLargeFile),
    /exceeds the 25 MB/,
  );
  assert.equal(textCalled, false);
});
