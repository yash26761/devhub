import type {
  Course,
  CourseDraft,
  LearningBackupPayload,
  LearningDailyGoal,
  LearningPath,
  LearningPathDraft,
  LearningStudyLog,
  LearningStudyLogDraft,
  Lesson,
  LessonDraft,
  ResourceBookmark,
  ResourceBookmarkDraft,
} from '../types/learning';
import { clampDurationMinutes } from '../utils/focusHelpers.ts';
import { DEFAULT_LEARNING_GOAL } from '../utils/learningHelpers.ts';
import { isSafeHttpUrl } from '../utils/markdown.ts';
import { getLocalIsoDate } from '../utils/projectHelpers.ts';
import { IndexedDbStore } from './indexedDbStore.ts';

export type PathDeleteMode = 'unlink' | 'cascade';

export interface LearningBackupImportSummary {
  addedCount: number;
  skippedCount: number;
  addedIds?: {
    pathIds: string[];
    courseIds: string[];
    lessonIds: string[];
    logIds: string[];
    goalIds: string[];
    bookmarkIds: string[];
  };
}

export interface LearningRepository {
  getPaths(): Promise<LearningPath[]>;
  createPath(draft: LearningPathDraft): Promise<LearningPath>;
  updatePath(
    id: string,
    patch: Partial<LearningPathDraft>,
  ): Promise<LearningPath>;
  deletePath(id: string, mode: PathDeleteMode): Promise<void>;

  getCourses(): Promise<Course[]>;
  createCourse(draft: CourseDraft): Promise<Course>;
  updateCourse(id: string, patch: Partial<CourseDraft>): Promise<Course>;
  deleteCourse(id: string): Promise<string[]>;

  getLessons(): Promise<Lesson[]>;
  createLesson(draft: LessonDraft): Promise<Lesson>;
  updateLesson(id: string, patch: Partial<LessonDraft>): Promise<Lesson>;
  deleteLesson(id: string): Promise<void>;

  getStudyLogs(): Promise<LearningStudyLog[]>;
  logStudySession(draft: LearningStudyLogDraft): Promise<LearningStudyLog>;

  getGoals(): Promise<LearningDailyGoal[]>;
  getGoal(dateKey: string): Promise<LearningDailyGoal | null>;
  saveGoal(
    dateKey: string,
    targetLessons: number,
    targetMinutes: number,
  ): Promise<LearningDailyGoal>;

  getBookmarks(): Promise<ResourceBookmark[]>;
  createBookmark(draft: ResourceBookmarkDraft): Promise<ResourceBookmark>;
  deleteBookmark(id: string): Promise<void>;

  importBackup(
    payload: LearningBackupPayload,
  ): Promise<LearningBackupImportSummary>;
  rollbackImport?(ids: {
    pathIds: readonly string[];
    courseIds: readonly string[];
    lessonIds: readonly string[];
    logIds: readonly string[];
    goalIds: readonly string[];
    bookmarkIds: readonly string[];
  }): Promise<void>;
}

function nextId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildPath(draft: LearningPathDraft): LearningPath {
  const now = new Date().toISOString();
  return {
    id: nextId('lpath'),
    title: draft.title.trim(),
    topic: draft.topic.trim() || 'General',
    description: draft.description.trim(),
    createdAt: now,
    updatedAt: now,
  };
}

function buildCourse(draft: CourseDraft): Course {
  const now = new Date().toISOString();
  return {
    id: nextId('course'),
    pathId: draft.pathId || undefined,
    title: draft.title.trim(),
    description: draft.description.trim(),
    tags: draft.tags.map((t) => t.trim()).filter(Boolean),
    createdAt: now,
    updatedAt: now,
  };
}

function buildLesson(draft: LessonDraft): Lesson {
  const now = new Date().toISOString();
  const isDone = draft.status === 'Completed';
  return {
    id: nextId('lesson'),
    courseId: draft.courseId,
    title: draft.title.trim(),
    status: draft.status,
    completedAt: isDone ? now : undefined,
    dateKey: isDone ? getLocalIsoDate(new Date(now)) : undefined,
    createdAt: now,
    updatedAt: now,
  };
}

function applyLessonPatch(
  existing: Lesson,
  patch: Partial<LessonDraft>,
): Lesson {
  const now = new Date().toISOString();
  const nextStatus = patch.status ?? existing.status;
  const completedAt =
    nextStatus === 'Completed'
      ? existing.status === 'Completed' && existing.completedAt
        ? existing.completedAt
        : now
      : undefined;
  const dateKey =
    nextStatus === 'Completed'
      ? existing.status === 'Completed' && existing.dateKey
        ? existing.dateKey
        : getLocalIsoDate(new Date(now))
      : undefined;

  return {
    ...existing,
    courseId: patch.courseId ?? existing.courseId,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    status: nextStatus,
    completedAt,
    dateKey,
    updatedAt: now,
  };
}

function buildStudyLog(draft: LearningStudyLogDraft): LearningStudyLog {
  const loggedAt = draft.loggedAt ?? new Date().toISOString();
  return {
    id: nextId('slog'),
    courseId: draft.courseId || undefined,
    lessonId: draft.lessonId || undefined,
    topic: draft.topic.trim(),
    minutes: Math.max(1, Math.round(draft.minutes)),
    dateKey: draft.dateKey ?? getLocalIsoDate(new Date(loggedAt)),
    loggedAt,
  };
}

function buildGoal(
  dateKey: string,
  targetLessons: number,
  targetMinutes: number,
): LearningDailyGoal {
  return {
    id: dateKey,
    targetLessons: clampDurationMinutes(
      targetLessons,
      1,
      50,
      DEFAULT_LEARNING_GOAL.targetLessons,
    ),
    targetMinutes: clampDurationMinutes(
      targetMinutes,
      5,
      1440,
      DEFAULT_LEARNING_GOAL.targetMinutes,
    ),
    updatedAt: new Date().toISOString(),
  };
}

function buildBookmark(draft: ResourceBookmarkDraft): ResourceBookmark {
  if (!isSafeHttpUrl(draft.url)) {
    throw new Error('Only safe HTTP or HTTPS URLs are allowed.');
  }
  const now = new Date().toISOString();
  return {
    id: nextId('bm'),
    title: draft.title.trim(),
    url: draft.url.trim(),
    description: draft.description.trim(),
    tags: draft.tags.map((t) => t.trim()).filter(Boolean),
    createdAt: now,
    updatedAt: now,
  };
}

export class IndexedDbLearningRepository implements LearningRepository {
  private readonly pathStore = new IndexedDbStore<LearningPath>(
    'devhub-learning-paths',
    'paths',
    1,
  );
  private readonly courseStore = new IndexedDbStore<Course>(
    'devhub-learning-courses',
    'courses',
    1,
  );
  private readonly lessonStore = new IndexedDbStore<Lesson>(
    'devhub-learning-lessons',
    'lessons',
    1,
  );
  private readonly logStore = new IndexedDbStore<LearningStudyLog>(
    'devhub-learning-logs',
    'logs',
    1,
  );
  private readonly goalStore = new IndexedDbStore<LearningDailyGoal>(
    'devhub-learning-goals',
    'goals',
    1,
  );
  private readonly bookmarkStore = new IndexedDbStore<ResourceBookmark>(
    'devhub-learning-bookmarks',
    'bookmarks',
    1,
  );

  getPaths() {
    return this.pathStore.getAll();
  }

  createPath(draft: LearningPathDraft) {
    return this.pathStore.add(buildPath(draft));
  }

  updatePath(id: string, patch: Partial<LearningPathDraft>) {
    return this.pathStore.updateById(id, (existing) => ({
      ...existing,
      title: patch.title !== undefined ? patch.title.trim() : existing.title,
      topic:
        patch.topic !== undefined
          ? patch.topic.trim() || 'General'
          : existing.topic,
      description:
        patch.description !== undefined
          ? patch.description.trim()
          : existing.description,
      updatedAt: new Date().toISOString(),
    }));
  }

  async deletePath(id: string, mode: PathDeleteMode): Promise<void> {
    const courses = await this.courseStore.getAll();
    const childCourses = courses.filter((c) => c.pathId === id);

    if (mode === 'unlink') {
      for (const course of childCourses) {
        await this.courseStore.updateById(course.id, (existing) => ({
          ...existing,
          pathId: undefined,
          updatedAt: new Date().toISOString(),
        }));
      }
    } else {
      for (const course of childCourses) {
        await this.deleteCourse(course.id);
      }
    }

    await this.pathStore.remove(id);
  }

  getCourses() {
    return this.courseStore.getAll();
  }

  async createCourse(draft: CourseDraft) {
    if (draft.pathId) {
      const paths = await this.pathStore.getAll();
      if (!paths.some((p) => p.id === draft.pathId)) {
        throw new Error('Selected learning path does not exist.');
      }
    }
    return this.courseStore.add(buildCourse(draft));
  }

  async updateCourse(id: string, patch: Partial<CourseDraft>) {
    if (patch.pathId) {
      const paths = await this.pathStore.getAll();
      if (!paths.some((p) => p.id === patch.pathId)) {
        throw new Error('Selected learning path does not exist.');
      }
    }
    return this.courseStore.updateById(id, (existing) => ({
      ...existing,
      pathId: patch.pathId !== undefined ? patch.pathId || undefined : existing.pathId,
      title: patch.title !== undefined ? patch.title.trim() : existing.title,
      description:
        patch.description !== undefined
          ? patch.description.trim()
          : existing.description,
      tags:
        patch.tags !== undefined
          ? patch.tags.map((t) => t.trim()).filter(Boolean)
          : existing.tags,
      updatedAt: new Date().toISOString(),
    }));
  }

  async deleteCourse(id: string): Promise<string[]> {
    const lessons = await this.lessonStore.getAll();
    const childLessonIds = lessons
      .filter((l) => l.courseId === id)
      .map((l) => l.id);
    for (const lessonId of childLessonIds) {
      await this.lessonStore.remove(lessonId);
    }
    await this.courseStore.remove(id);
    return childLessonIds;
  }

  getLessons() {
    return this.lessonStore.getAll();
  }

  async createLesson(draft: LessonDraft) {
    const courses = await this.courseStore.getAll();
    if (!courses.some((c) => c.id === draft.courseId)) {
      throw new Error('Cannot add lesson to a non-existent course.');
    }
    return this.lessonStore.add(buildLesson(draft));
  }

  updateLesson(id: string, patch: Partial<LessonDraft>) {
    return this.lessonStore.updateById(id, (existing) =>
      applyLessonPatch(existing, patch),
    );
  }

  deleteLesson(id: string) {
    return this.lessonStore.remove(id);
  }

  getStudyLogs() {
    return this.logStore.getAll();
  }

  logStudySession(draft: LearningStudyLogDraft) {
    return this.logStore.add(buildStudyLog(draft));
  }

  getGoals() {
    return this.goalStore.getAll();
  }

  async getGoal(dateKey: string) {
    const all = await this.goalStore.getAll();
    return all.find((g) => g.id === dateKey) ?? null;
  }

  async saveGoal(
    dateKey: string,
    targetLessons: number,
    targetMinutes: number,
  ) {
    const existing = await this.getGoal(dateKey);
    const next = buildGoal(dateKey, targetLessons, targetMinutes);
    if (existing) {
      return this.goalStore.updateById(dateKey, () => next);
    }
    return this.goalStore.add(next);
  }

  getBookmarks() {
    return this.bookmarkStore.getAll();
  }

  createBookmark(draft: ResourceBookmarkDraft) {
    return this.bookmarkStore.add(buildBookmark(draft));
  }

  deleteBookmark(id: string) {
    return this.bookmarkStore.remove(id);
  }

  async importBackup(
    payload: LearningBackupPayload,
  ): Promise<LearningBackupImportSummary> {
    const pathRes = await this.pathStore.importMany(payload.paths);
    const allPaths = await this.pathStore.getAll();
    const validPathIds = new Set(allPaths.map((p) => p.id));

    const validCourses = payload.courses.filter(
      (c) => !c.pathId || validPathIds.has(c.pathId),
    );
    const courseRes = await this.courseStore.importMany(validCourses);
    const allCourses = await this.courseStore.getAll();
    const validCourseIds = new Set(allCourses.map((c) => c.id));

    const validLessons = payload.lessons.filter((l) =>
      validCourseIds.has(l.courseId),
    );
    const lessonRes = await this.lessonStore.importMany(validLessons);

    const logRes = await this.logStore.importMany(payload.studyLogs);
    const goalRes = await this.goalStore.importMany(payload.goals);
    const bmRes = await this.bookmarkStore.importMany(payload.bookmarks);

    return {
      addedCount:
        pathRes.added.length +
        courseRes.added.length +
        lessonRes.added.length +
        logRes.added.length +
        goalRes.added.length +
        bmRes.added.length,
      skippedCount:
        pathRes.skippedCount +
        courseRes.skippedCount +
        lessonRes.skippedCount +
        logRes.skippedCount +
        goalRes.skippedCount +
        bmRes.skippedCount,
    };
  }
}

export class InMemoryLearningRepository implements LearningRepository {
  private readonly paths = new Map<string, LearningPath>();
  private readonly courses = new Map<string, Course>();
  private readonly lessons = new Map<string, Lesson>();
  private readonly logs = new Map<string, LearningStudyLog>();
  private readonly goals = new Map<string, LearningDailyGoal>();
  private readonly bookmarks = new Map<string, ResourceBookmark>();

  async getPaths() {
    return Array.from(this.paths.values());
  }

  async createPath(draft: LearningPathDraft) {
    const record = buildPath(draft);
    this.paths.set(record.id, record);
    return record;
  }

  async updatePath(id: string, patch: Partial<LearningPathDraft>) {
    const existing = this.paths.get(id);
    if (!existing) throw new Error(`Path "${id}" not found.`);
    const updated: LearningPath = {
      ...existing,
      title: patch.title !== undefined ? patch.title.trim() : existing.title,
      topic:
        patch.topic !== undefined
          ? patch.topic.trim() || 'General'
          : existing.topic,
      description:
        patch.description !== undefined
          ? patch.description.trim()
          : existing.description,
      updatedAt: new Date().toISOString(),
    };
    this.paths.set(id, updated);
    return updated;
  }

  async deletePath(id: string, mode: PathDeleteMode) {
    for (const course of Array.from(this.courses.values())) {
      if (course.pathId === id) {
        if (mode === 'unlink') {
          this.courses.set(course.id, {
            ...course,
            pathId: undefined,
            updatedAt: new Date().toISOString(),
          });
        } else {
          await this.deleteCourse(course.id);
        }
      }
    }
    this.paths.delete(id);
  }

  async getCourses() {
    return Array.from(this.courses.values());
  }

  async createCourse(draft: CourseDraft) {
    if (draft.pathId && !this.paths.has(draft.pathId)) {
      throw new Error('Selected learning path does not exist.');
    }
    const record = buildCourse(draft);
    this.courses.set(record.id, record);
    return record;
  }

  async updateCourse(id: string, patch: Partial<CourseDraft>) {
    const existing = this.courses.get(id);
    if (!existing) throw new Error(`Course "${id}" not found.`);
    if (patch.pathId && !this.paths.has(patch.pathId)) {
      throw new Error('Selected learning path does not exist.');
    }
    const updated: Course = {
      ...existing,
      pathId: patch.pathId !== undefined ? patch.pathId || undefined : existing.pathId,
      title: patch.title !== undefined ? patch.title.trim() : existing.title,
      description:
        patch.description !== undefined
          ? patch.description.trim()
          : existing.description,
      tags:
        patch.tags !== undefined
          ? patch.tags.map((t) => t.trim()).filter(Boolean)
          : existing.tags,
      updatedAt: new Date().toISOString(),
    };
    this.courses.set(id, updated);
    return updated;
  }

  async deleteCourse(id: string) {
    const removedLessonIds: string[] = [];
    for (const [lessonId, lesson] of this.lessons.entries()) {
      if (lesson.courseId === id) {
        this.lessons.delete(lessonId);
        removedLessonIds.push(lessonId);
      }
    }
    this.courses.delete(id);
    return removedLessonIds;
  }

  async getLessons() {
    return Array.from(this.lessons.values());
  }

  async createLesson(draft: LessonDraft) {
    if (!this.courses.has(draft.courseId)) {
      throw new Error('Cannot add lesson to a non-existent course.');
    }
    const record = buildLesson(draft);
    this.lessons.set(record.id, record);
    return record;
  }

  async updateLesson(id: string, patch: Partial<LessonDraft>) {
    const existing = this.lessons.get(id);
    if (!existing) throw new Error(`Lesson "${id}" not found.`);
    const updated = applyLessonPatch(existing, patch);
    this.lessons.set(id, updated);
    return updated;
  }

  async deleteLesson(id: string) {
    this.lessons.delete(id);
  }

  async getStudyLogs() {
    return Array.from(this.logs.values());
  }

  async logStudySession(draft: LearningStudyLogDraft) {
    const record = buildStudyLog(draft);
    this.logs.set(record.id, record);
    return record;
  }

  async getGoals() {
    return Array.from(this.goals.values());
  }

  async getGoal(dateKey: string) {
    return this.goals.get(dateKey) ?? null;
  }

  async saveGoal(
    dateKey: string,
    targetLessons: number,
    targetMinutes: number,
  ) {
    const goal = buildGoal(dateKey, targetLessons, targetMinutes);
    this.goals.set(dateKey, goal);
    return goal;
  }

  async getBookmarks() {
    return Array.from(this.bookmarks.values());
  }

  async createBookmark(draft: ResourceBookmarkDraft) {
    const record = buildBookmark(draft);
    this.bookmarks.set(record.id, record);
    return record;
  }

  async deleteBookmark(id: string) {
    this.bookmarks.delete(id);
  }

  async importBackup(
    payload: LearningBackupPayload,
  ): Promise<LearningBackupImportSummary> {
    const pathIds: string[] = [];
    const courseIds: string[] = [];
    const lessonIds: string[] = [];
    const logIds: string[] = [];
    const goalIds: string[] = [];
    const bookmarkIds: string[] = [];
    let skippedCount = 0;

    for (const p of payload.paths) {
      if (this.paths.has(p.id)) skippedCount += 1;
      else {
        this.paths.set(p.id, p);
        pathIds.push(p.id);
      }
    }
    for (const c of payload.courses) {
      if (this.courses.has(c.id)) skippedCount += 1;
      else {
        this.courses.set(c.id, c);
        courseIds.push(c.id);
      }
    }
    for (const l of payload.lessons) {
      if (this.lessons.has(l.id) || !this.courses.has(l.courseId)) {
        skippedCount += 1;
      } else {
        this.lessons.set(l.id, l);
        lessonIds.push(l.id);
      }
    }
    for (const s of payload.studyLogs) {
      if (this.logs.has(s.id)) skippedCount += 1;
      else {
        this.logs.set(s.id, s);
        logIds.push(s.id);
      }
    }
    for (const g of payload.goals) {
      if (this.goals.has(g.id)) skippedCount += 1;
      else {
        this.goals.set(g.id, g);
        goalIds.push(g.id);
      }
    }
    for (const b of payload.bookmarks) {
      if (this.bookmarks.has(b.id)) skippedCount += 1;
      else {
        this.bookmarks.set(b.id, b);
        bookmarkIds.push(b.id);
      }
    }

    return {
      addedCount:
        pathIds.length +
        courseIds.length +
        lessonIds.length +
        logIds.length +
        goalIds.length +
        bookmarkIds.length,
      skippedCount,
      addedIds: {
        pathIds,
        courseIds,
        lessonIds,
        logIds,
        goalIds,
        bookmarkIds,
      },
    };
  }

  async rollbackImport(ids: {
    pathIds: readonly string[];
    courseIds: readonly string[];
    lessonIds: readonly string[];
    logIds: readonly string[];
    goalIds: readonly string[];
    bookmarkIds: readonly string[];
  }): Promise<void> {
    for (const id of ids.bookmarkIds) this.bookmarks.delete(id);
    for (const id of ids.goalIds) this.goals.delete(id);
    for (const id of ids.logIds) this.logs.delete(id);
    for (const id of ids.lessonIds) this.lessons.delete(id);
    for (const id of ids.courseIds) this.courses.delete(id);
    for (const id of ids.pathIds) this.paths.delete(id);
  }
}

export const learningRepository: LearningRepository =
  new IndexedDbLearningRepository();
