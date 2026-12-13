import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemoryNoteRepository } from '../src/repositories/noteRepository.ts';
import { isSafeHttpUrl, parseMarkdown } from '../src/utils/markdown.ts';
import {
  filterNotes,
  NoteAutosaveTracker,
  parseAndValidateNoteBackup,
  serializeNotesBackup,
} from '../src/utils/noteHelpers.ts';

test('Note repository CRUD: create, read, update, and remove', async () => {
  const repo = new InMemoryNoteRepository();

  const created = await repo.create({
    title: 'Architecture Decision',
    content: '# ADR 001\nUse IndexedDB locally.',
    folder: 'Architecture',
    tags: ['adr', 'storage'],
    isPinned: false,
    isFavorite: false,
  });

  assert.ok(created.id);
  assert.equal((await repo.getAll()).length, 1);

  const updated = await repo.update(created.id, {
    title: 'ADR 001: Local Storage',
    isPinned: true,
    isFavorite: true,
  });
  assert.equal(updated.title, 'ADR 001: Local Storage');
  assert.equal(updated.isPinned, true);
  assert.equal(updated.isFavorite, true);

  await assert.rejects(() => repo.update('missing-note', { title: 'x' }));

  await repo.remove(created.id);
  assert.equal((await repo.getAll()).length, 0);
});

test('Search, folder/tag/favorite filters, and pinned-first sorting', async () => {
  const repo = new InMemoryNoteRepository();
  const n1 = await repo.create({
    title: 'Older Unpinned',
    content: 'Contains SQLite notes',
    folder: 'Architecture',
    tags: ['db'],
    isPinned: false,
    isFavorite: false,
  });
  const n2 = await repo.create({
    title: 'Pinned Runbook',
    content: 'Restart worker safely',
    folder: 'Runbooks',
    tags: ['ops', 'cli'],
    isPinned: true,
    isFavorite: true,
  });

  // Simulate n1 having a newer timestamp than n2, yet n2 should still sort first because it is pinned
  const notes = [
    { ...n1, updatedAt: '2026-12-13T12:00:00.000Z' },
    { ...n2, updatedAt: '2026-12-13T09:00:00.000Z' },
  ];

  const allSorted = filterNotes(notes, {
    query: '',
    folder: 'all',
    tag: 'all',
    favoritesOnly: false,
  });
  assert.equal(allSorted[0]?.id, n2.id);

  assert.equal(
    filterNotes(notes, {
      query: 'SQLite',
      folder: 'Architecture',
      tag: 'db',
      favoritesOnly: false,
    }).length,
    1,
  );

  assert.equal(
    filterNotes(notes, {
      query: '',
      folder: 'all',
      tag: 'ops',
      favoritesOnly: true,
    }).length,
    1,
  );
});

test('Markdown parser handles blocks, inline formatting, and rejects unsafe links', () => {
  assert.equal(isSafeHttpUrl('https://example.com'), true);
  assert.equal(isSafeHttpUrl('http://localhost:5173'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>'), false);

  const md = [
    '# Heading 1',
    '## Heading 2',
    '### Heading 3',
    '',
    'Paragraph with **bold**, *italic*, `inline`, [safe](https://devhub.local) and [bad](javascript:alert(1)).',
    '',
    '> Quote line',
    '',
    '- Item A',
    '- Item B',
    '',
    '1. First',
    '2. Second',
    '',
    '---',
    '',
    '```ts',
    'const x = 1;',
    '```',
  ].join('\n');

  const blocks = parseMarkdown(md);
  assert.equal(blocks[0]?.type, 'heading');
  assert.equal(blocks[1]?.type, 'heading');
  assert.equal(blocks[2]?.type, 'heading');

  const para = blocks[3];
  assert.equal(para?.type, 'paragraph');
  if (para?.type === 'paragraph') {
    const links = para.inlines.filter((n) => n.type === 'link');
    assert.equal(links.length, 1);
    assert.equal(links[0]?.type === 'link' && links[0].href, 'https://devhub.local');
  }

  assert.equal(blocks[4]?.type, 'blockquote');
  assert.equal(blocks[5]?.type, 'list');
  assert.equal(blocks[6]?.type, 'list');
  assert.equal(blocks[7]?.type, 'hr');
  assert.equal(blocks[8]?.type, 'codeblock');
});

test('Backup validation and non-overwriting import', async () => {
  const repo = new InMemoryNoteRepository();
  const original = await repo.create({
    title: 'Original Note',
    content: 'Keep intact',
    folder: 'General',
    tags: ['keep'],
    isPinned: false,
    isFavorite: true,
  });

  const backupJson = serializeNotesBackup([original]);
  const parsed = parseAndValidateNoteBackup(backupJson);
  assert.equal(parsed.ok, true);

  const otherRepo = new InMemoryNoteRepository();
  const fresh = await otherRepo.create({
    title: 'Fresh Note',
    content: 'New content',
    folder: 'Ideas',
    tags: ['new'],
    isPinned: false,
    isFavorite: false,
  });

  const duplicate = { ...original, title: 'OVERWRITTEN' };
  const summary = await repo.importMany([duplicate, fresh]);
  assert.equal(summary.added.length, 1);
  assert.equal(summary.skippedCount, 1);

  const stored = await repo.getAll();
  assert.equal(
    stored.find((n) => n.id === original.id)?.title,
    'Original Note',
  );

  // Invalid backup rejects entire payload
  assert.equal(parseAndValidateNoteBackup('').ok, false);
  assert.equal(parseAndValidateNoteBackup('{invalid').ok, false);
  assert.equal(
    parseAndValidateNoteBackup(JSON.stringify({ version: 2, notes: [] })).ok,
    false,
  );
  assert.equal(
    parseAndValidateNoteBackup(
      JSON.stringify({ version: 1, notes: [{ id: '1' }] }),
    ).ok,
    false,
  );
});

test('Autosave tracker prevents stale revisions from being treated as latest', () => {
  const tracker = new NoteAutosaveTracker();
  const r1 = tracker.nextRevision('note-1');
  const r2 = tracker.nextRevision('note-1');

  assert.equal(tracker.isLatest('note-1', r1), false);
  assert.equal(tracker.isLatest('note-1', r2), true);
  assert.equal(tracker.isLatest('note-2', 1), false);
});
