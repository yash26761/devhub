import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemorySnippetRepository } from '../src/repositories/snippetRepository.ts';
import {
  filterSnippets,
  parseAndValidateSnippetBackup,
  parseTagsInput,
  serializeSnippetsBackup,
} from '../src/utils/snippetHelpers.ts';

test('Repository CRUD: create, read, update, favorite, and remove', async () => {
  const repo = new InMemorySnippetRepository();

  const created = await repo.create({
    title: 'Debounce Hook',
    description: 'Delays value updates in React',
    language: 'TypeScript',
    code: 'export function useDebounce<T>(v: T) { return v; }',
    category: 'UI Components',
    tags: ['react', 'hooks'],
    isFavorite: false,
  });

  assert.ok(created.id);
  assert.equal(created.title, 'Debounce Hook');
  assert.equal(created.isFavorite, false);

  const allAfterCreate = await repo.getAll();
  assert.equal(allAfterCreate.length, 1);

  const updated = await repo.update(created.id, {
    title: 'useDebounce Hook',
    isFavorite: true,
  });
  assert.equal(updated.title, 'useDebounce Hook');
  assert.equal(updated.isFavorite, true);

  await assert.rejects(() => repo.update('non-existent-id', { title: 'x' }));

  await repo.remove(created.id);
  const allAfterDelete = await repo.getAll();
  assert.equal(allAfterDelete.length, 0);
});

test('Backup export, validation, and non-overwriting import', async () => {
  const repo = new InMemorySnippetRepository();
  const first = await repo.create({
    title: 'Original Snippet',
    description: 'Do not overwrite me',
    language: 'Python',
    code: 'print("original")',
    category: 'CLI & Scripts',
    tags: ['python'],
    isFavorite: true,
  });

  const backupJson = serializeSnippetsBackup([first]);
  const parsed = parseAndValidateSnippetBackup(backupJson);
  assert.equal(parsed.ok, true);

  // Attempt to import a modified record with the SAME id plus a new record
  const secondRepo = new InMemorySnippetRepository();
  const second = await secondRepo.create({
    title: 'New Imported Snippet',
    description: 'Fresh item',
    language: 'SQL',
    code: 'SELECT 1;',
    category: 'Database',
    tags: ['sql'],
    isFavorite: false,
  });

  const conflictingCopy = { ...first, title: 'SHOULD NOT OVERWRITE' };
  const importSummary = await repo.importMany([conflictingCopy, second]);

  assert.equal(importSummary.added.length, 1);
  assert.equal(importSummary.skippedCount, 1);

  const stored = await repo.getAll();
  const originalStored = stored.find((s) => s.id === first.id);
  assert.equal(originalStored?.title, 'Original Snippet');

  // Invalid backup formats
  assert.equal(parseAndValidateSnippetBackup('').ok, false);
  assert.equal(parseAndValidateSnippetBackup('{bad').ok, false);
  assert.equal(
    parseAndValidateSnippetBackup(JSON.stringify({ version: 2, snippets: [] }))
      .ok,
    false,
  );
  assert.equal(
    parseAndValidateSnippetBackup(
      JSON.stringify({ version: 1, snippets: [{ id: '1' }] }),
    ).ok,
    false,
  );
});

test('Discovery: search by title, description, code, and filter by language, category, favorites', async () => {
  const repo = new InMemorySnippetRepository();
  const a = await repo.create({
    title: 'Fetch JSON',
    description: 'Typed wrapper around fetch',
    language: 'TypeScript',
    code: 'await fetch(url)',
    category: 'API & Networking',
    tags: ['http', 'fetch'],
    isFavorite: true,
  });
  const b = await repo.create({
    title: 'Postgres Index',
    description: 'Create GIN index for jsonb',
    language: 'SQL',
    code: 'CREATE INDEX idx ON items USING GIN (data);',
    category: 'Database',
    tags: ['postgres'],
    isFavorite: false,
  });

  const all = [a, b];

  assert.equal(
    filterSnippets(all, {
      query: 'GIN',
      language: 'all',
      category: 'all',
      favoritesOnly: false,
    }).length,
    1,
  );

  assert.equal(
    filterSnippets(all, {
      query: 'Typed wrapper',
      language: 'all',
      category: 'all',
      favoritesOnly: false,
    }).length,
    1,
  );

  assert.equal(
    filterSnippets(all, {
      query: '',
      language: 'TypeScript',
      category: 'all',
      favoritesOnly: true,
    }).length,
    1,
  );

  assert.equal(
    filterSnippets(all, {
      query: '',
      language: 'all',
      category: 'Database',
      favoritesOnly: true,
    }).length,
    0,
  );

  assert.deepEqual(parseTagsInput('react, hooks, React, , ts'), [
    'react',
    'hooks',
    'ts',
  ]);
});
