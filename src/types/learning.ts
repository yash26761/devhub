export type LessonStatus = 'Not Started' | 'In Progress' | 'Completed';

export interface LearningPath {
  id: string;
  title: string;
  topic: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface LearningPathDraft {
  title: string;
  topic: string;
  description: string;
}

export interface Course {
  id: string;
  pathId?: string;
  title: string;
  description: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CourseDraft {
  pathId?: string;
  title: string;
  description: string;
  tags: string[];
}

export interface Lesson {
  id: string;
  courseId: string;
  title: string;
  status: LessonStatus;
  completedAt?: string;
  dateKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LessonDraft {
  courseId: string;
  title: string;
  status: LessonStatus;
}

export interface LearningStudyLog {
  id: string;
  courseId?: string;
  lessonId?: string;
  topic: string;
  minutes: number;
  dateKey: string; // YYYY-MM-DD
  loggedAt: string;
}

export interface LearningStudyLogDraft {
  courseId?: string;
  lessonId?: string;
  topic: string;
  minutes: number;
  dateKey?: string;
  loggedAt?: string;
}

export interface LearningDailyGoal {
  id: string; // YYYY-MM-DD
  targetLessons: number;
  targetMinutes: number;
  updatedAt: string;
}

export interface ResourceBookmark {
  id: string;
  title: string;
  url: string;
  description: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ResourceBookmarkDraft {
  title: string;
  url: string;
  description: string;
  tags: string[];
}

export interface LearningBackupPayload {
  version: 1;
  exportedAt: string;
  paths: LearningPath[];
  courses: Course[];
  lessons: Lesson[];
  studyLogs: LearningStudyLog[];
  goals: LearningDailyGoal[];
  bookmarks: ResourceBookmark[];
}
