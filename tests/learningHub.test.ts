import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemoryLearningRepository } from '../src/repositories/learningRepository.ts';
import {
  calculateCourseProgress,
  calculateDailyLearningSummary,
  calculateLearningStreak,
  calculatePathProgress,
  filterBookmarks,
  parseAndValidateLearningBackup,
  serializeLearningBackup,
} from '../src/utils/learningHelpers.ts';

test('Path, course, and lesson CRUD with cascade and unlink path deletion', async () => {
  const repo = new InMemoryLearningRepository();

  const path = await repo.createPath({
    title: 'Full-Stack TypeScript',
    topic: 'TypeScript',
    description: 'End-to-end typed apps',
  });
  const course = await repo.createCourse({
    pathId: path.id,
    title: 'Advanced Types',
    description: 'Generics and conditional types',
    tags: ['ts'],
  });
  const lesson = await repo.createLesson({
    courseId: course.id,
    title: 'Mapped Types',
    status: 'Not Started',
  });

  // Unlink deletion retains course and lesson
  await repo.deletePath(path.id, 'unlink');
  assert.equal((await repo.getPaths()).length, 0);
  const retainedCourses = await repo.getCourses();
  assert.equal(retainedCourses.length, 1);
  assert.equal(retainedCourses[0]?.pathId, undefined);
  assert.equal((await repo.getLessons()).length, 1);

  // Cascade path deletion removes courses and lessons
  const path2 = await repo.createPath({
    title: 'Systems Rust',
    topic: 'Rust',
    description: 'Memory safety',
  });
  await repo.updateCourse(course.id, { pathId: path2.id });
  await repo.deletePath(path2.id, 'cascade');
  assert.equal((await repo.getPaths()).length, 0);
  assert.equal((await repo.getCourses()).length, 0);
  assert.equal((await repo.getLessons()).length, 0);
  assert.ok(lesson.id);
});

test('Course and path progress calculations and completed lesson date recording', async () => {
  const repo = new InMemoryLearningRepository();
  const path = await repo.createPath({
    title: 'Web Performance',
    topic: 'Performance',
    description: 'Core Web Vitals',
  });
  const course = await repo.createCourse({
    pathId: path.id,
    title: 'Rendering',
    description: 'Paint and layout',
    tags: ['web'],
  });

  const l1 = await repo.createLesson({
    courseId: course.id,
    title: 'Critical Rendering Path',
    status: 'In Progress',
  });
  await repo.createLesson({
    courseId: course.id,
    title: 'Code Splitting',
    status: 'Not Started',
  });

  const updated = await repo.updateLesson(l1.id, { status: 'Completed' });
  assert.ok(updated.completedAt);
  assert.ok(updated.dateKey);

  const lessons = await repo.getLessons();
  const courses = await repo.getCourses();
  assert.deepEqual(calculateCourseProgress(lessons), {
    total: 2,
    completed: 1,
    percentage: 50,
  });
  assert.deepEqual(calculatePathProgress(path.id, courses, lessons), {
    total: 2,
    completed: 1,
    percentage: 50,
  });
});

test('Learning streaks, daily goals, and actual study-time aggregation', async () => {
  const repo = new InMemoryLearningRepository();
  const course = await repo.createCourse({
    title: 'Algorithms',
    description: 'Graphs & DP',
    tags: ['cs'],
  });
  const l1 = await repo.createLesson({
    courseId: course.id,
    title: 'BFS & DFS',
    status: 'Completed',
  });
  // Simulate completed on 2026-12-12 and study log on 2026-12-13
  const lessons = [{ ...l1, dateKey: '2026-12-12' }];
  const logToday = await repo.logStudySession({
    courseId: course.id,
    topic: 'Graph traversal practice',
    minutes: 35,
    dateKey: '2026-12-13',
  });

  const streak = calculateLearningStreak(lessons, [logToday], '2026-12-13');
  assert.equal(streak, 2);

  // Gap breaks streak
  const streakWithGap = calculateLearningStreak(
    [{ ...l1, dateKey: '2026-12-10' }],
    [],
    '2026-12-13',
  );
  assert.equal(streakWithGap, 0);

  const goal = await repo.saveGoal('2026-12-13', 1, 30);
  const lToday = await repo.createLesson({
    courseId: course.id,
    title: 'Dijkstra',
    status: 'Completed',
  });
  const summary = calculateDailyLearningSummary(
    [{ ...lToday, dateKey: '2026-12-13' }],
    [logToday],
    goal,
    '2026-12-13',
  );
  assert.equal(summary.completedLessonsToday, 1);
  assert.equal(summary.studyMinutesToday, 35);
  assert.equal(summary.goalReached, true);
});

test('Resource bookmarks validate safe URLs and support search/tag filtering', async () => {
  const repo = new InMemoryLearningRepository();

  await assert.rejects(() =>
    repo.createBookmark({
      title: 'XSS',
      url: 'javascript:alert(1)',
      description: 'Unsafe',
      tags: ['bad'],
    }),
  );

  const b1 = await repo.createBookmark({
    title: 'React Docs',
    url: 'https://react.dev',
    description: 'Official React documentation',
    tags: ['react', 'frontend'],
  });
  const b2 = await repo.createBookmark({
    title: 'MDN IndexedDB',
    url: 'https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API',
    description: 'Browser storage guide',
    tags: ['storage', 'web'],
  });

  assert.equal(filterBookmarks([b1, b2], 'IndexedDB', 'all').length, 1);
  assert.equal(filterBookmarks([b1, b2], '', 'react').length, 1);
});

test('Learning backup validation and non-overwriting import', async () => {
  const repo = new InMemoryLearningRepository();
  const path = await repo.createPath({
    title: 'Keep Path',
    topic: 'General',
    description: 'Original',
  });

  const backupJson = serializeLearningBackup({
    paths: await repo.getPaths(),
    courses: await repo.getCourses(),
    lessons: await repo.getLessons(),
    studyLogs: await repo.getStudyLogs(),
    goals: await repo.getGoals(),
    bookmarks: await repo.getBookmarks(),
  });

  const parsed = parseAndValidateLearningBackup(backupJson);
  assert.equal(parsed.ok, true);

  if (parsed.ok) {
    const modifiedPayload = {
      ...parsed.payload,
      paths: [{ ...path, title: 'OVERWRITTEN' }],
    };
    const summary = await repo.importBackup(modifiedPayload);
    assert.equal(summary.addedCount, 0);
    assert.equal(summary.skippedCount, 1);
    assert.equal((await repo.getPaths())[0]?.title, 'Keep Path');
  }

  // Reject unsafe bookmark URL in backup
  const unsafeBackup = JSON.stringify({
    version: 1,
    exportedAt: new Date().toISOString(),
    paths: [],
    courses: [],
    lessons: [],
    studyLogs: [],
    goals: [],
    bookmarks: [
      {
        id: 'bm-1',
        title: 'Bad',
        url: 'javascript:alert(1)',
        description: '',
        tags: [],
        createdAt: '2026-12-13T00:00:00Z',
        updatedAt: '2026-12-13T00:00:00Z',
      },
    ],
  });
  assert.equal(parseAndValidateLearningBackup(unsafeBackup).ok, false);
});
