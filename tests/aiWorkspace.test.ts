import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUILTIN_PROMPT_IDS,
  BUILTIN_PROMPTS,
} from '../src/data/builtinPrompts.ts';
import { InMemoryAiWorkspaceRepository } from '../src/repositories/aiWorkspaceRepository.ts';
import type { DisplayPrompt } from '../src/types/aiWorkspace.ts';
import {
  extractPromptVariables,
  filterAiNotes,
  filterPrompts,
  parseAndValidateAiWorkspaceBackup,
  renderPromptTemplate,
  serializeAiWorkspaceBackup,
  validateLocalProviderProfile,
} from '../src/utils/aiWorkspaceHelpers.ts';

test('Built-in prompts cover all 6 required categories', () => {
  const required = [
    'Code Review',
    'Refactoring',
    'Bug Triage',
    'Test Generation',
    'Architecture Design',
    'Documentation',
  ];
  const present = new Set(BUILTIN_PROMPTS.map((p) => p.category));
  for (const cat of required) {
    assert.ok(present.has(cat as (typeof BUILTIN_PROMPTS)[number]['category']));
  }
});

test('Prompt Composer extracts variables, handles repeated placeholders, and handles empty values safely', () => {
  const template =
    'Review {{language}} code for {{goal}}. Use {{language}} idioms. Missing: {{missing}}.';
  const vars = extractPromptVariables(template);
  assert.deepEqual(vars, ['language', 'goal', 'missing']);

  const rendered = renderPromptTemplate(template, {
    language: 'TypeScript',
    goal: 'type safety',
    missing: '',
  });
  assert.equal(
    rendered,
    'Review TypeScript code for type safety. Use TypeScript idioms. Missing: {{missing}}.',
  );
});

test('Custom prompt CRUD, search, filtering, and favorites', async () => {
  const repo = new InMemoryAiWorkspaceRepository();
  const created = await repo.createPrompt({
    title: 'SQL Query Explainer',
    category: 'Custom',
    description: 'Explain Postgres query plans',
    template: 'Explain {{query}}',
    tags: ['sql', 'postgres'],
    isFavorite: false,
  });

  assert.equal((await repo.getPrompts()).length, 1);

  const updated = await repo.updatePrompt(created.id, {
    isFavorite: true,
    title: 'Postgres Explain Plan',
  });
  assert.equal(updated.isFavorite, true);
  assert.equal(updated.title, 'Postgres Explain Plan');

  const displayList: DisplayPrompt[] = [
    ...BUILTIN_PROMPTS.map((p) => ({ ...p, isFavorite: false })),
    updated,
  ];

  assert.equal(
    filterPrompts(displayList, {
      query: 'Postgres',
      category: 'all',
      favoritesOnly: true,
      sourceFilter: 'custom',
    }).length,
    1,
  );
  assert.equal(
    filterPrompts(displayList, {
      query: '',
      category: 'Code Review',
      favoritesOnly: false,
      sourceFilter: 'builtin',
    }).length,
    1,
  );

  await repo.deletePrompt(created.id);
  assert.equal((await repo.getPrompts()).length, 0);
});

test('Local AI notes CRUD and search/tag filtering', async () => {
  const repo = new InMemoryAiWorkspaceRepository();
  const n1 = await repo.createNote({
    title: 'Auth Refactor Session',
    promptText: 'Review auth middleware',
    responseNotes: 'Extracted JWT verification helper',
    tags: ['auth', 'security'],
  });
  await repo.updateNote(n1.id, { responseNotes: 'Updated notes' });

  const notes = await repo.getNotes();
  assert.equal(notes.length, 1);
  assert.equal(filterAiNotes(notes, 'JWT', 'all').length, 0);
  assert.equal(filterAiNotes(notes, 'Updated', 'security').length, 1);

  await repo.deleteNote(n1.id);
  assert.equal((await repo.getNotes()).length, 0);
});

test('Local provider profile validates safe HTTP/HTTPS URLs only', () => {
  assert.equal(
    validateLocalProviderProfile({
      label: 'Ollama',
      baseUrl: 'http://localhost:11434',
      model: 'llama3.2',
    }).ok,
    true,
  );
  assert.equal(
    validateLocalProviderProfile({
      label: 'Bad',
      baseUrl: 'javascript:alert(1)',
      model: 'x',
    }).ok,
    false,
  );
});

test('AI Workspace backup validation and non-overwriting import', async () => {
  const repo = new InMemoryAiWorkspaceRepository();
  const prompt = await repo.createPrompt({
    title: 'Original Prompt',
    category: 'Custom',
    description: 'Keep',
    template: 'Hello {{name}}',
    tags: ['test'],
    isFavorite: true,
  });
  const note = await repo.createNote({
    title: 'Original Note',
    promptText: 'Prompt',
    responseNotes: 'Notes',
    tags: ['runbook'],
  });

  const backupJson = serializeAiWorkspaceBackup([prompt], [note]);
  const parsed = parseAndValidateAiWorkspaceBackup(backupJson);
  assert.equal(parsed.ok, true);

  if (parsed.ok) {
    const builtinCollision = {
      ...prompt,
      id: Array.from(BUILTIN_PROMPT_IDS)[0]!,
    };
    const summary = await repo.importBackup({
      ...parsed.payload,
      prompts: [
        { ...prompt, title: 'OVERWRITTEN' },
        builtinCollision,
      ],
      notes: [{ ...note, title: 'OVERWRITTEN' }],
    });
    assert.equal(summary.addedPrompts.length, 0);
    assert.equal(summary.skippedPrompts, 2);
    assert.equal(summary.addedNotes.length, 0);
    assert.equal(summary.skippedNotes, 1);
    assert.equal((await repo.getPrompts())[0]?.title, 'Original Prompt');
  }

  assert.equal(parseAndValidateAiWorkspaceBackup('{bad').ok, false);
  assert.equal(
    parseAndValidateAiWorkspaceBackup(
      JSON.stringify({ version: 2, prompts: [], notes: [] }),
    ).ok,
    false,
  );
});
