import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUILTIN_COMMANDS,
  BUILTIN_COMMAND_IDS,
} from '../src/data/builtinCommands.ts';
import { InMemoryCommandRepository } from '../src/repositories/commandRepository.ts';
import type { DisplayCommand } from '../src/types/command.ts';
import {
  filterCommands,
  parseAndValidateCommandBackup,
  serializeCommandsBackup,
} from '../src/utils/commandHelpers.ts';

test('Built-in command library covers all 7 required categories with complete metadata', () => {
  const requiredCategories = [
    'Git',
    'npm',
    'Node.js',
    'Python',
    'PowerShell',
    'Linux',
    'Docker',
  ];

  const categoriesPresent = new Set(BUILTIN_COMMANDS.map((c) => c.category));
  for (const category of requiredCategories) {
    assert.ok(
      categoriesPresent.has(category as (typeof BUILTIN_COMMANDS)[number]['category']),
      `Missing built-in category: ${category}`,
    );
  }

  for (const cmd of BUILTIN_COMMANDS) {
    assert.ok(cmd.id && cmd.name && cmd.command && cmd.description);
    assert.ok(cmd.tags.length > 0);
    assert.equal(cmd.source, 'builtin');
  }
});

test('Custom command CRUD: create, read, update, favorite, and remove', async () => {
  const repo = new InMemoryCommandRepository();

  const created = await repo.create({
    name: 'List Listening Ports',
    command: 'netstat -ano | findstr LISTENING',
    description: 'Show active listening TCP ports on Windows.',
    category: 'PowerShell',
    tags: ['network', 'ports'],
    example: 'netstat -ano | findstr :3000',
    argumentsNote: '-a: all connections; -n: numeric; -o: owning PID.',
    isFavorite: false,
  });

  assert.ok(created.id);
  assert.equal(created.source, 'custom');
  assert.equal((await repo.getAll()).length, 1);

  const updated = await repo.update(created.id, {
    name: 'List TCP Ports',
    isFavorite: true,
  });
  assert.equal(updated.name, 'List TCP Ports');
  assert.equal(updated.isFavorite, true);

  await assert.rejects(() => repo.update('missing-id', { name: 'nope' }));

  await repo.remove(created.id);
  assert.equal((await repo.getAll()).length, 0);
});

test('Backup export, validation, and duplicate ID / built-in collision protection', async () => {
  const repo = new InMemoryCommandRepository();
  const original = await repo.create({
    name: 'Docker Prune',
    command: 'docker system prune -f',
    description: 'Remove unused containers and networks.',
    category: 'Docker',
    tags: ['docker', 'cleanup'],
    isFavorite: true,
  });

  const exportedJson = serializeCommandsBackup([original]);
  const parsed = parseAndValidateCommandBackup(exportedJson);
  assert.equal(parsed.ok, true);

  const otherRepo = new InMemoryCommandRepository();
  const fresh = await otherRepo.create({
    name: 'Pytest Quiet',
    command: 'pytest -q',
    description: 'Run pytest with concise output.',
    category: 'Python',
    tags: ['python', 'test'],
    isFavorite: false,
  });

  const duplicateOriginal = { ...original, name: 'OVERWRITTEN' };
  const builtinCollision = {
    ...fresh,
    id: Array.from(BUILTIN_COMMAND_IDS)[0]!,
  };

  const summary = await repo.importMany([
    duplicateOriginal,
    builtinCollision,
    fresh,
  ]);
  assert.equal(summary.added.length, 1);
  assert.equal(summary.skippedCount, 2);

  const stored = await repo.getAll();
  assert.equal(
    stored.find((c) => c.id === original.id)?.name,
    'Docker Prune',
  );

  // Invalid backup payloads
  assert.equal(parseAndValidateCommandBackup('').ok, false);
  assert.equal(parseAndValidateCommandBackup('{bad').ok, false);
  assert.equal(
    parseAndValidateCommandBackup(JSON.stringify({ version: 2, commands: [] }))
      .ok,
    false,
  );
  assert.equal(
    parseAndValidateCommandBackup(
      JSON.stringify({ version: 1, commands: [{ id: 'x', source: 'builtin' }] }),
    ).ok,
    false,
  );
});

test('Discovery: search name, command, description, tags and filter by category/favorites', async () => {
  const repo = new InMemoryCommandRepository();
  const custom = await repo.create({
    name: 'Tail Systemd Journal',
    command: 'journalctl -u nginx -f',
    description: 'Follow nginx service logs.',
    category: 'Linux',
    tags: ['systemd', 'nginx'],
    isFavorite: true,
  });

  const displayList: DisplayCommand[] = [
    ...BUILTIN_COMMANDS.map((c) => ({ ...c, isFavorite: false })),
    custom,
  ];

  assert.equal(
    filterCommands(displayList, {
      query: 'journalctl',
      category: 'all',
      favoritesOnly: false,
      sourceFilter: 'all',
    }).length,
    1,
  );

  assert.equal(
    filterCommands(displayList, {
      query: 'nginx',
      category: 'Linux',
      favoritesOnly: true,
      sourceFilter: 'custom',
    }).length,
    1,
  );

  assert.ok(
    filterCommands(displayList, {
      query: '',
      category: 'Git',
      favoritesOnly: false,
      sourceFilter: 'builtin',
    }).length >= 3,
  );
});
