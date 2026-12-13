import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemoryCommandRepository } from '../src/repositories/commandRepository.ts';
import { InMemoryFocusRepository } from '../src/repositories/focusRepository.ts';
import { InMemoryLearningRepository } from '../src/repositories/learningRepository.ts';
import { InMemoryNoteRepository } from '../src/repositories/noteRepository.ts';
import { InMemoryProjectRepository } from '../src/repositories/projectRepository.ts';
import { InMemorySnippetRepository } from '../src/repositories/snippetRepository.ts';
import { loadDashboardSummary } from '../src/utils/dashboardHelpers.ts';

test('Dashboard aggregates live statistics across all modules including Learning Hub', async () => {
  const projectRepo = new InMemoryProjectRepository();
  const snippetRepo = new InMemorySnippetRepository();
  const commandRepo = new InMemoryCommandRepository();
  const focusRepo = new InMemoryFocusRepository();
  const noteRepo = new InMemoryNoteRepository();
  const learningRepo = new InMemoryLearningRepository();

  const pActive = await projectRepo.createProject({
    title: 'DEVHUB',
    description: 'Core workspace',
    status: 'Active',
    tags: ['React'],
  });
  await projectRepo.createProject({
    title: 'Docs Site',
    description: 'Static docs',
    status: 'Planning',
    tags: ['Vite'],
  });

  await projectRepo.createTask({
    projectId: pActive.id,
    title: 'Overdue Task',
    description: '',
    priority: 'Urgent',
    status: 'Todo',
    dueDate: '2026-12-10',
  });
  await projectRepo.createTask({
    projectId: pActive.id,
    title: 'Upcoming Task',
    description: '',
    priority: 'High',
    status: 'In Progress',
    dueDate: '2026-12-20',
  });
  await projectRepo.createTask({
    projectId: pActive.id,
    title: 'Finished Task',
    description: '',
    priority: 'Low',
    status: 'Done',
  });

  await snippetRepo.create({
    title: 'useTheme',
    description: 'Theme hook',
    language: 'TypeScript',
    code: 'export const useTheme = () => {};',
    category: 'UI Components',
    tags: ['react'],
    isFavorite: true,
  });
  await snippetRepo.create({
    title: 'Select All',
    description: 'SQL query',
    language: 'SQL',
    code: 'SELECT * FROM items;',
    category: 'Database',
    tags: ['sql'],
    isFavorite: false,
  });

  await commandRepo.create({
    name: 'Build App',
    command: 'npm run build',
    description: 'Production build',
    category: 'npm',
    tags: ['build'],
    isFavorite: true,
  });

  await focusRepo.saveGoal('2026-12-13', 2, 50);
  await focusRepo.recordSession({
    timerRunId: 'run-dash-1',
    mode: 'work',
    durationMinutes: 25,
    dateKey: '2026-12-13',
  });
  await focusRepo.recordSession({
    timerRunId: 'run-dash-break',
    mode: 'break',
    durationMinutes: 5,
    dateKey: '2026-12-13',
  });

  await noteRepo.create({
    title: 'System Design',
    content: '# Notes',
    folder: 'Architecture',
    tags: ['design'],
    isPinned: true,
    isFavorite: true,
  });
  await noteRepo.create({
    title: 'Release Checklist',
    content: '- Run tests',
    folder: 'Runbooks',
    tags: ['release'],
    isPinned: false,
    isFavorite: false,
  });

  const lPath = await learningRepo.createPath({
    title: 'Systems Engineering',
    topic: 'Systems',
    description: 'Core systems',
  });
  const lCourse = await learningRepo.createCourse({
    pathId: lPath.id,
    title: 'Concurrency',
    description: 'Threads and async',
    tags: ['async'],
  });
  const lLesson = await learningRepo.createLesson({
    courseId: lCourse.id,
    title: 'Event Loop',
    status: 'Completed',
  });
  // Ensure lesson dateKey matches test todayIsoDate
  await learningRepo.updateLesson(lLesson.id, { status: 'In Progress' });
  await learningRepo.updateLesson(lLesson.id, { status: 'Completed' });
  await learningRepo.saveGoal('2026-12-13', 2, 60);
  await learningRepo.logStudySession({
    courseId: lCourse.id,
    topic: 'Event loop deep dive',
    minutes: 30,
    dateKey: '2026-12-13',
  });

  const { summary, errors } = await loadDashboardSummary(
    {
      projects: projectRepo,
      snippets: snippetRepo,
      commands: commandRepo,
      focus: focusRepo,
      notes: noteRepo,
      learning: learningRepo,
    },
    '2026-12-13',
  );

  assert.equal(errors.length, 0);
  assert.equal(summary.totalProjects, 2);
  assert.equal(summary.activeProjects, 1);
  assert.equal(summary.completedTasks, 1);
  assert.equal(summary.pendingTasks, 2);
  assert.equal(summary.totalSnippets, 2);
  assert.equal(summary.favoriteSnippets, 1);
  assert.equal(summary.totalCustomCommands, 1);
  assert.equal(summary.favoriteCustomCommands, 1);
  assert.equal(summary.focusTodaySessions, 1);
  assert.equal(summary.focusTodayMinutes, 25);
  assert.equal(summary.focusTargetSessions, 2);
  assert.equal(summary.focusTargetMinutes, 50);
  assert.equal(summary.focusSessionProgressPercent, 50);
  assert.equal(summary.focusMinutesProgressPercent, 50);
  assert.equal(summary.focusGoalReached, false);
  assert.equal(summary.totalNotes, 2);
  assert.equal(summary.pinnedNotes, 1);
  assert.equal(summary.favoriteNotes, 1);
  assert.equal(summary.recentNotes.length, 2);
  assert.equal(summary.learningTotalPaths, 1);
  assert.equal(summary.learningTotalCourses, 1);
  assert.equal(summary.learningCompletedLessons, 1);
  assert.equal(summary.learningTodayMinutes, 30);
  assert.equal(summary.learningStreakDays, 1);
  assert.equal(summary.learningMinutesProgressPercent, 50);
  assert.equal(summary.recentStudyLogs.length, 1);

  assert.equal(summary.recentProjects.length, 2);
  assert.equal(summary.upcomingTasks.length, 2);
  // Overdue task is prioritized first
  assert.equal(summary.upcomingTasks[0]?.task.title, 'Overdue Task');
  assert.equal(summary.upcomingTasks[0]?.isOverdue, true);
  assert.equal(summary.upcomingTasks[1]?.isOverdue, false);
  assert.equal(summary.recentSnippets.length, 2);
});

test('Dashboard handles empty databases gracefully', async () => {
  const { summary, errors } = await loadDashboardSummary(
    {
      projects: new InMemoryProjectRepository(),
      snippets: new InMemorySnippetRepository(),
      commands: new InMemoryCommandRepository(),
    },
    '2026-12-13',
  );

  assert.equal(errors.length, 0);
  assert.equal(summary.totalProjects, 0);
  assert.equal(summary.activeProjects, 0);
  assert.equal(summary.completedTasks, 0);
  assert.equal(summary.pendingTasks, 0);
  assert.equal(summary.totalSnippets, 0);
  assert.equal(summary.favoriteSnippets, 0);
  assert.equal(summary.totalCustomCommands, 0);
  assert.equal(summary.favoriteCustomCommands, 0);
  assert.deepEqual(summary.recentProjects, []);
  assert.deepEqual(summary.upcomingTasks, []);
  assert.deepEqual(summary.recentSnippets, []);
});

test('Dashboard captures repository errors without crashing', async () => {
  const { summary, errors } = await loadDashboardSummary({
    projects: {
      getAllProjects: async () => {
        throw new Error('Projects store unavailable');
      },
      getAllTasks: async () => [],
    },
    snippets: new InMemorySnippetRepository(),
    commands: {
      getAll: async () => {
        throw new Error('Commands store unavailable');
      },
    },
    focus: {
      getSessions: async () => {
        throw new Error('Focus sessions unavailable');
      },
      getGoal: async () => null,
    },
    notes: {
      getAll: async () => {
        throw new Error('Notes store unavailable');
      },
    },
    learning: {
      getPaths: async () => {
        throw new Error('Learning paths unavailable');
      },
      getCourses: async () => [],
      getLessons: async () => [],
      getStudyLogs: async () => [],
      getGoal: async () => null,
    },
  });

  assert.equal(errors.length, 5);
  assert.match(errors[0] ?? '', /Projects store unavailable/);
  assert.match(errors[1] ?? '', /Commands store unavailable/);
  assert.match(errors[2] ?? '', /Focus sessions unavailable/);
  assert.match(errors[3] ?? '', /Notes store unavailable/);
  assert.match(errors[4] ?? '', /Learning paths unavailable/);
  assert.equal(summary.totalProjects, 0);
  assert.equal(summary.totalSnippets, 0);
});
