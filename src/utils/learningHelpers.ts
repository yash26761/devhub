import type {
  Course,
  LearningBackupPayload,
  LearningDailyGoal,
  LearningPath,
  LearningStudyLog,
  Lesson,
  LessonStatus,
  ResourceBookmark,
} from '../types/learning';
import { clampDurationMinutes } from './focusHelpers.ts';
import { isSafeHttpUrl } from './markdown.ts';
import { getLocalIsoDate } from './projectHelpers.ts';

export const LESSON_STATUSES: readonly LessonStatus[] = [
  'Not Started',
  'In Progress',
  'Completed',
];

export const DEFAULT_LEARNING_GOAL = {
  targetLessons: 2,
  targetMinutes: 45,
};

export interface LearningProgress {
  total: number;
  completed: number;
  percentage: number;
}

export function calculateCourseProgress(
  lessons: readonly Lesson[],
): LearningProgress {
  const total = lessons.length;
  if (total === 0) {
    return { total: 0, completed: 0, percentage: 0 };
  }
  const completed = lessons.filter((l) => l.status === 'Completed').length;
  return {
    total,
    completed,
    percentage: Math.round((completed / total) * 100),
  };
}

export function calculatePathProgress(
  pathId: string,
  courses: readonly Course[],
  lessons: readonly Lesson[],
): LearningProgress {
  const courseIds = new Set(
    courses.filter((c) => c.pathId === pathId).map((c) => c.id),
  );
  const pathLessons = lessons.filter((l) => courseIds.has(l.courseId));
  return calculateCourseProgress(pathLessons);
}

function shiftIsoDate(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map((v) => Number.parseInt(v, 10));
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + deltaDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calculateLearningStreak(
  lessons: readonly Lesson[],
  studyLogs: readonly LearningStudyLog[],
  todayKey = getLocalIsoDate(),
): number {
  const activeDates = new Set<string>();

  for (const lesson of lessons) {
    if (lesson.status === 'Completed' && lesson.dateKey) {
      activeDates.add(lesson.dateKey);
    }
  }
  for (const log of studyLogs) {
    if (log.minutes > 0 && log.dateKey) {
      activeDates.add(log.dateKey);
    }
  }

  if (activeDates.size === 0) {
    return 0;
  }

  let cursor = activeDates.has(todayKey)
    ? todayKey
    : shiftIsoDate(todayKey, -1);

  if (!activeDates.has(cursor)) {
    return 0;
  }

  let streak = 0;
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = shiftIsoDate(cursor, -1);
  }
  return streak;
}

export interface DailyLearningSummary {
  dateKey: string;
  completedLessonsToday: number;
  studyMinutesToday: number;
  targetLessons: number;
  targetMinutes: number;
  lessonProgressPercent: number;
  minutesProgressPercent: number;
  goalReached: boolean;
  streakDays: number;
}

export function calculateDailyLearningSummary(
  lessons: readonly Lesson[],
  studyLogs: readonly LearningStudyLog[],
  goal: LearningDailyGoal | null,
  dateKey = getLocalIsoDate(),
): DailyLearningSummary {
  const completedLessonsToday = lessons.filter(
    (l) => l.status === 'Completed' && l.dateKey === dateKey,
  ).length;

  const studyMinutesToday = studyLogs
    .filter((log) => log.dateKey === dateKey)
    .reduce((sum, log) => sum + log.minutes, 0);

  const targetLessons = clampDurationMinutes(
    goal?.targetLessons ?? DEFAULT_LEARNING_GOAL.targetLessons,
    1,
    50,
    DEFAULT_LEARNING_GOAL.targetLessons,
  );
  const targetMinutes = clampDurationMinutes(
    goal?.targetMinutes ?? DEFAULT_LEARNING_GOAL.targetMinutes,
    5,
    1440,
    DEFAULT_LEARNING_GOAL.targetMinutes,
  );

  const lessonProgressPercent = Math.min(
    100,
    Math.round((completedLessonsToday / targetLessons) * 100),
  );
  const minutesProgressPercent = Math.min(
    100,
    Math.round((studyMinutesToday / targetMinutes) * 100),
  );

  return {
    dateKey,
    completedLessonsToday,
    studyMinutesToday,
    targetLessons,
    targetMinutes,
    lessonProgressPercent,
    minutesProgressPercent,
    goalReached:
      completedLessonsToday >= targetLessons &&
      studyMinutesToday >= targetMinutes,
    streakDays: calculateLearningStreak(lessons, studyLogs, dateKey),
  };
}

export function filterBookmarks(
  bookmarks: readonly ResourceBookmark[],
  query: string,
  tagFilter: string,
): ResourceBookmark[] {
  const q = query.trim().toLowerCase();
  return [...bookmarks]
    .filter((bm) => {
      if (
        tagFilter !== 'all' &&
        !bm.tags.some((t) => t.toLowerCase() === tagFilter.toLowerCase())
      ) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        bm.title.toLowerCase().includes(q) ||
        bm.description.toLowerCase().includes(q) ||
        bm.url.toLowerCase().includes(q) ||
        bm.tags.some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function serializeLearningBackup(data: {
  paths: readonly LearningPath[];
  courses: readonly Course[];
  lessons: readonly Lesson[];
  studyLogs: readonly LearningStudyLog[];
  goals: readonly LearningDailyGoal[];
  bookmarks: readonly ResourceBookmark[];
}): string {
  const payload: LearningBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    paths: [...data.paths],
    courses: [...data.courses],
    lessons: [...data.lessons],
    studyLogs: [...data.studyLogs],
    goals: [...data.goals],
    bookmarks: [...data.bookmarks],
  };
  return JSON.stringify(payload, null, 2);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isOptionalString(v: unknown): v is string | undefined {
  return v === undefined || typeof v === 'string';
}

function isValidPath(v: unknown): v is LearningPath {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    isNonEmptyString(r.id) &&
    isNonEmptyString(r.title) &&
    typeof r.topic === 'string' &&
    typeof r.description === 'string' &&
    isNonEmptyString(r.createdAt) &&
    isNonEmptyString(r.updatedAt)
  );
}

function isValidCourse(v: unknown): v is Course {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    isNonEmptyString(r.id) &&
    isOptionalString(r.pathId) &&
    isNonEmptyString(r.title) &&
    typeof r.description === 'string' &&
    Array.isArray(r.tags) &&
    r.tags.every((t) => typeof t === 'string') &&
    isNonEmptyString(r.createdAt) &&
    isNonEmptyString(r.updatedAt)
  );
}

function isValidLesson(v: unknown): v is Lesson {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    isNonEmptyString(r.id) &&
    isNonEmptyString(r.courseId) &&
    isNonEmptyString(r.title) &&
    typeof r.status === 'string' &&
    (LESSON_STATUSES as readonly string[]).includes(r.status) &&
    isOptionalString(r.completedAt) &&
    isOptionalString(r.dateKey) &&
    isNonEmptyString(r.createdAt) &&
    isNonEmptyString(r.updatedAt)
  );
}

function isValidStudyLog(v: unknown): v is LearningStudyLog {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    isNonEmptyString(r.id) &&
    isOptionalString(r.courseId) &&
    isOptionalString(r.lessonId) &&
    isNonEmptyString(r.topic) &&
    typeof r.minutes === 'number' &&
    Number.isFinite(r.minutes) &&
    r.minutes > 0 &&
    isNonEmptyString(r.dateKey) &&
    isNonEmptyString(r.loggedAt)
  );
}

function isValidGoal(v: unknown): v is LearningDailyGoal {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    isNonEmptyString(r.id) &&
    typeof r.targetLessons === 'number' &&
    Number.isFinite(r.targetLessons) &&
    r.targetLessons >= 1 &&
    typeof r.targetMinutes === 'number' &&
    Number.isFinite(r.targetMinutes) &&
    r.targetMinutes >= 5 &&
    isNonEmptyString(r.updatedAt)
  );
}

function isValidBookmark(v: unknown): v is ResourceBookmark {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    isNonEmptyString(r.id) &&
    isNonEmptyString(r.title) &&
    isNonEmptyString(r.url) &&
    isSafeHttpUrl(r.url) &&
    typeof r.description === 'string' &&
    Array.isArray(r.tags) &&
    r.tags.every((t) => typeof t === 'string') &&
    isNonEmptyString(r.createdAt) &&
    isNonEmptyString(r.updatedAt)
  );
}

export type LearningBackupParseResult =
  | { ok: true; payload: LearningBackupPayload }
  | { ok: false; error: string };

export function validateLearningBackupObject(
  parsed: unknown,
): LearningBackupParseResult {
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (
    obj.version !== 1 ||
    !Array.isArray(obj.paths) ||
    !Array.isArray(obj.courses) ||
    !Array.isArray(obj.lessons) ||
    !Array.isArray(obj.studyLogs) ||
    !Array.isArray(obj.goals) ||
    !Array.isArray(obj.bookmarks)
  ) {
    return {
      ok: false,
      error:
        'Unsupported backup format. Expected version 1 Learning Hub payload.',
    };
  }

  const pathIds = new Set<string>();
  const paths: LearningPath[] = [];
  for (let i = 0; i < obj.paths.length; i += 1) {
    const p = obj.paths[i];
    if (!isValidPath(p)) {
      return { ok: false, error: `Invalid learning path at index ${i}.` };
    }
    pathIds.add(p.id);
    paths.push({
      id: p.id,
      title: p.title,
      topic: p.topic,
      description: p.description,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    });
  }

  const courseIds = new Set<string>();
  const courses: Course[] = [];
  for (let i = 0; i < obj.courses.length; i += 1) {
    const c = obj.courses[i];
    if (!isValidCourse(c)) {
      return { ok: false, error: `Invalid course at index ${i}.` };
    }
    if (c.pathId && !pathIds.has(c.pathId)) {
      return {
        ok: false,
        error: `Course "${c.title}" references missing path "${c.pathId}".`,
      };
    }
    courseIds.add(c.id);
    courses.push({
      id: c.id,
      pathId: c.pathId,
      title: c.title,
      description: c.description,
      tags: [...c.tags],
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    });
  }

  const lessonIds = new Set<string>();
  const lessons: Lesson[] = [];
  for (let i = 0; i < obj.lessons.length; i += 1) {
    const l = obj.lessons[i];
    if (!isValidLesson(l)) {
      return { ok: false, error: `Invalid lesson at index ${i}.` };
    }
    if (!courseIds.has(l.courseId)) {
      return {
        ok: false,
        error: `Lesson "${l.title}" references missing course "${l.courseId}".`,
      };
    }
    lessonIds.add(l.id);
    lessons.push({
      id: l.id,
      courseId: l.courseId,
      title: l.title,
      status: l.status,
      completedAt: l.completedAt,
      dateKey: l.dateKey,
      createdAt: l.createdAt,
      updatedAt: l.updatedAt,
    });
  }

  const studyLogs: LearningStudyLog[] = [];
  for (let i = 0; i < obj.studyLogs.length; i += 1) {
    const s = obj.studyLogs[i];
    if (!isValidStudyLog(s)) {
      return { ok: false, error: `Invalid study log at index ${i}.` };
    }
    if (s.courseId && !courseIds.has(s.courseId)) {
      return {
        ok: false,
        error: `Study log references missing course "${s.courseId}".`,
      };
    }
    if (s.lessonId && !lessonIds.has(s.lessonId)) {
      return {
        ok: false,
        error: `Study log references missing lesson "${s.lessonId}".`,
      };
    }
    studyLogs.push({
      id: s.id,
      courseId: s.courseId,
      lessonId: s.lessonId,
      topic: s.topic,
      minutes: s.minutes,
      dateKey: s.dateKey,
      loggedAt: s.loggedAt,
    });
  }

  const goals: LearningDailyGoal[] = [];
  for (let i = 0; i < obj.goals.length; i += 1) {
    const g = obj.goals[i];
    if (!isValidGoal(g)) {
      return { ok: false, error: `Invalid daily goal at index ${i}.` };
    }
    goals.push({
      id: g.id,
      targetLessons: g.targetLessons,
      targetMinutes: g.targetMinutes,
      updatedAt: g.updatedAt,
    });
  }

  const bookmarks: ResourceBookmark[] = [];
  for (let i = 0; i < obj.bookmarks.length; i += 1) {
    const b = obj.bookmarks[i];
    if (!isValidBookmark(b)) {
      return {
        ok: false,
        error: `Invalid or unsafe bookmark at index ${i}.`,
      };
    }
    bookmarks.push({
      id: b.id,
      title: b.title,
      url: b.url,
      description: b.description,
      tags: [...b.tags],
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
    });
  }

  return {
    ok: true,
    payload: {
      version: 1,
      exportedAt:
        typeof obj.exportedAt === 'string' && !Number.isNaN(Date.parse(obj.exportedAt))
          ? obj.exportedAt
          : new Date().toISOString(),
      paths,
      courses,
      lessons,
      studyLogs,
      goals,
      bookmarks,
    },
  };
}

export function parseAndValidateLearningBackup(
  rawJson: string,
): LearningBackupParseResult {
  if (!rawJson.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  return validateLearningBackupObject(parsed);
}
