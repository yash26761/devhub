import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemoryProjectRepository } from '../src/repositories/projectRepository.ts';
import {
  calculateProjectProgress,
  filterProjects,
  filterTasks,
  isTaskOverdue,
  parseAndValidateProjectBackup,
  serializeProjectBackup,
} from '../src/utils/projectHelpers.ts';

test('Project CRUD and cascade delete prevent orphaned tasks', async () => {
  const repo = new InMemoryProjectRepository();

  const project = await repo.createProject({
    title: 'DEVHUB Core',
    description: 'Local-first developer workspace',
    status: 'Active',
    startDate: '2026-12-01',
    targetDate: '2026-12-31',
    tags: ['React', 'TypeScript'],
  });

  assert.ok(project.id);
  assert.equal((await repo.getAllProjects()).length, 1);

  const updated = await repo.updateProject(project.id, {
    status: 'On Hold',
    title: 'DEVHUB Core v2',
  });
  assert.equal(updated.status, 'On Hold');
  assert.equal(updated.title, 'DEVHUB Core v2');

  const task = await repo.createTask({
    projectId: project.id,
    title: 'Setup IndexedDB',
    description: 'Create shared store',
    priority: 'High',
    status: 'Todo',
  });
  assert.equal((await repo.getAllTasks()).length, 1);

  const removedTasks = await repo.deleteProject(project.id);
  assert.deepEqual(removedTasks, [task.id]);
  assert.equal((await repo.getAllProjects()).length, 0);
  assert.equal((await repo.getAllTasks()).length, 0);
});

test('Task CRUD, Kanban status updates, progress calculation, and overdue detection', async () => {
  const repo = new InMemoryProjectRepository();
  const project = await repo.createProject({
    title: 'API Service',
    description: 'Backend API',
    status: 'Active',
    tags: ['Node.js'],
  });

  await assert.rejects(() =>
    repo.createTask({
      projectId: 'missing-project',
      title: 'Orphan',
      description: '',
      priority: 'Low',
      status: 'Todo',
    }),
  );

  const t1 = await repo.createTask({
    projectId: project.id,
    title: 'Design Schema',
    description: 'Define tables',
    priority: 'Urgent',
    status: 'Todo',
    dueDate: '2026-12-10',
  });
  const t2 = await repo.createTask({
    projectId: project.id,
    title: 'Write Endpoints',
    description: 'REST routes',
    priority: 'Medium',
    status: 'In Progress',
    dueDate: '2026-12-20',
  });

  assert.equal(isTaskOverdue(t1, '2026-12-13'), true);
  assert.equal(isTaskOverdue(t2, '2026-12-13'), false);

  await repo.updateTask(t1.id, { status: 'Done' });
  const tasks = await repo.getAllTasks();
  const doneTask = tasks.find((t) => t.id === t1.id)!;
  assert.equal(isTaskOverdue(doneTask, '2026-12-13'), false);

  const progress = calculateProjectProgress(tasks);
  assert.deepEqual(progress, { total: 2, completed: 1, percentage: 50 });

  await repo.deleteTask(t2.id);
  assert.equal((await repo.getAllTasks()).length, 1);
});

test('Search and filtering for projects and tasks', async () => {
  const repo = new InMemoryProjectRepository();
  const p1 = await repo.createProject({
    title: 'Mobile App',
    description: 'iOS client',
    status: 'Planning',
    tags: ['Swift'],
  });
  const p2 = await repo.createProject({
    title: 'Web Dashboard',
    description: 'React UI',
    status: 'Active',
    tags: ['React'],
  });

  const t1 = await repo.createTask({
    projectId: p2.id,
    title: 'Fix Sidebar',
    description: 'Responsive drawer',
    priority: 'High',
    status: 'Review',
  });

  assert.equal(filterProjects([p1, p2], 'React', 'all').length, 1);
  assert.equal(filterProjects([p1, p2], '', 'Planning').length, 1);

  assert.equal(
    filterTasks([t1], {
      query: 'drawer',
      status: 'Review',
      priority: 'High',
      projectId: p2.id,
    }).length,
    1,
  );
  assert.equal(
    filterTasks([t1], {
      query: '',
      status: 'Done',
      priority: 'all',
      projectId: p2.id,
    }).length,
    0,
  );
});

test('Backup export, referential integrity validation, and non-overwriting import', async () => {
  const sourceRepo = new InMemoryProjectRepository();
  const p = await sourceRepo.createProject({
    title: 'Original Project',
    description: 'Keep intact',
    status: 'Active',
    tags: ['Vite'],
  });
  const t = await sourceRepo.createTask({
    projectId: p.id,
    title: 'Original Task',
    description: 'Keep intact',
    priority: 'Medium',
    status: 'Todo',
  });

  const backupJson = serializeProjectBackup([p], [t]);
  const parsed = parseAndValidateProjectBackup(backupJson);
  assert.equal(parsed.ok, true);

  // Reject orphaned task in backup
  const brokenBackup = JSON.stringify({
    version: 1,
    exportedAt: new Date().toISOString(),
    projects: [p],
    tasks: [{ ...t, projectId: 'non-existent-project' }],
  });
  assert.equal(parseAndValidateProjectBackup(brokenBackup).ok, false);

  // Import into repo that already has p & t -> should skip without overwriting
  const modifiedP = { ...p, title: 'OVERWRITTEN' };
  const summary = await sourceRepo.importBackup([modifiedP], [t]);
  assert.equal(summary.addedProjects.length, 0);
  assert.equal(summary.skippedProjects, 1);
  assert.equal(summary.addedTasks.length, 0);
  assert.equal(summary.skippedTasks, 1);

  const storedProjects = await sourceRepo.getAllProjects();
  assert.equal(storedProjects[0]?.title, 'Original Project');
});
