import type {
  ActiveTimerState,
  FocusDailyGoal,
  FocusSession,
  FocusSessionDraft,
  FocusTask,
  FocusTimerSettings,
} from '../types/focus';
import {
  clampDurationMinutes,
  DEFAULT_DAILY_GOAL,
  DEFAULT_TIMER_SETTINGS,
  validatePersistedTimerState,
  validateTimerSettings,
} from '../utils/focusHelpers.ts';
import { getLocalIsoDate } from '../utils/projectHelpers.ts';
import { IndexedDbStore } from './indexedDbStore.ts';

export interface FocusRepository {
  getTasks(): Promise<FocusTask[]>;
  createTask(title: string): Promise<FocusTask>;
  toggleTask(id: string): Promise<FocusTask>;
  deleteTask(id: string): Promise<void>;

  getSessions(): Promise<FocusSession[]>;
  recordSession(draft: FocusSessionDraft): Promise<FocusSession | null>;

  getGoal(dateKey: string): Promise<FocusDailyGoal | null>;
  getGoals(): Promise<FocusDailyGoal[]>;
  saveGoal(
    dateKey: string,
    targetSessions: number,
    targetMinutes: number,
  ): Promise<FocusDailyGoal>;

  importBackup(data: {
    tasks: readonly FocusTask[];
    sessions: readonly FocusSession[];
    goals: readonly FocusDailyGoal[];
  }): Promise<{
    addedCount: number;
    skippedCount: number;
    addedTaskIds: string[];
    addedSessionIds: string[];
    addedGoalIds: string[];
  }>;
  rollbackImport?(ids: {
    taskIds: readonly string[];
    sessionIds: readonly string[];
    goalIds: readonly string[];
  }): Promise<void>;
}

function nextId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function createTaskRecord(title: string): FocusTask {
  const now = new Date().toISOString();
  return {
    id: nextId('ftask'),
    title: title.trim(),
    completed: false,
    createdAt: now,
    updatedAt: now,
  };
}

function createSessionRecord(draft: FocusSessionDraft): FocusSession {
  const completedAt = draft.completedAt ?? new Date().toISOString();
  return {
    id: nextId('fsess'),
    timerRunId: draft.timerRunId,
    mode: draft.mode,
    durationMinutes: Math.max(1, Math.round(draft.durationMinutes)),
    taskId: draft.taskId,
    taskTitle: draft.taskTitle,
    completedAt,
    dateKey: draft.dateKey ?? getLocalIsoDate(new Date(completedAt)),
  };
}

function createGoalRecord(
  dateKey: string,
  targetSessions: number,
  targetMinutes: number,
): FocusDailyGoal {
  return {
    id: dateKey,
    targetSessions: clampDurationMinutes(
      targetSessions,
      1,
      50,
      DEFAULT_DAILY_GOAL.targetSessions,
    ),
    targetMinutes: clampDurationMinutes(
      targetMinutes,
      5,
      1440,
      DEFAULT_DAILY_GOAL.targetMinutes,
    ),
    updatedAt: new Date().toISOString(),
  };
}

export class IndexedDbFocusRepository implements FocusRepository {
  private readonly taskStore = new IndexedDbStore<FocusTask>(
    'devhub-focus-tasks',
    'tasks',
    1,
  );
  private readonly sessionStore = new IndexedDbStore<FocusSession>(
    'devhub-focus-sessions',
    'sessions',
    1,
  );
  private readonly goalStore = new IndexedDbStore<FocusDailyGoal>(
    'devhub-focus-goals',
    'goals',
    1,
  );

  getTasks(): Promise<FocusTask[]> {
    return this.taskStore.getAll();
  }

  createTask(title: string): Promise<FocusTask> {
    if (!title.trim()) {
      return Promise.reject(new Error('Focus task title is required.'));
    }
    return this.taskStore.add(createTaskRecord(title));
  }

  toggleTask(id: string): Promise<FocusTask> {
    return this.taskStore.updateById(id, (existing) => ({
      ...existing,
      completed: !existing.completed,
      updatedAt: new Date().toISOString(),
    }));
  }

  deleteTask(id: string): Promise<void> {
    return this.taskStore.remove(id);
  }

  getSessions(): Promise<FocusSession[]> {
    return this.sessionStore.getAll();
  }

  async recordSession(draft: FocusSessionDraft): Promise<FocusSession | null> {
    const existing = await this.sessionStore.getAll();
    if (existing.some((s) => s.timerRunId === draft.timerRunId)) {
      return null;
    }
    return this.sessionStore.add(createSessionRecord(draft));
  }

  async getGoal(dateKey: string): Promise<FocusDailyGoal | null> {
    const all = await this.goalStore.getAll();
    return all.find((g) => g.id === dateKey) ?? null;
  }

  getGoals(): Promise<FocusDailyGoal[]> {
    return this.goalStore.getAll();
  }

  async importBackup(data: {
    tasks: readonly FocusTask[];
    sessions: readonly FocusSession[];
    goals: readonly FocusDailyGoal[];
  }) {
    const tRes = await this.taskStore.importMany(data.tasks);
    const sRes = await this.sessionStore.importMany(data.sessions);
    const gRes = await this.goalStore.importMany(data.goals);
    return {
      addedCount:
        tRes.added.length + sRes.added.length + gRes.added.length,
      skippedCount:
        tRes.skippedCount + sRes.skippedCount + gRes.skippedCount,
      addedTaskIds: tRes.added.map((t) => t.id),
      addedSessionIds: sRes.added.map((s) => s.id),
      addedGoalIds: gRes.added.map((g) => g.id),
    };
  }

  async saveGoal(
    dateKey: string,
    targetSessions: number,
    targetMinutes: number,
  ): Promise<FocusDailyGoal> {
    const existing = await this.getGoal(dateKey);
    const next = createGoalRecord(dateKey, targetSessions, targetMinutes);
    if (existing) {
      return this.goalStore.updateById(dateKey, () => next);
    }
    return this.goalStore.add(next);
  }
}

export class InMemoryFocusRepository implements FocusRepository {
  private readonly tasks = new Map<string, FocusTask>();
  private readonly sessions = new Map<string, FocusSession>();
  private readonly goals = new Map<string, FocusDailyGoal>();

  async getTasks(): Promise<FocusTask[]> {
    return Array.from(this.tasks.values());
  }

  async createTask(title: string): Promise<FocusTask> {
    if (!title.trim()) {
      throw new Error('Focus task title is required.');
    }
    const task = createTaskRecord(title);
    this.tasks.set(task.id, task);
    return task;
  }

  async toggleTask(id: string): Promise<FocusTask> {
    const existing = this.tasks.get(id);
    if (!existing) {
      throw new Error(`Focus task "${id}" was not found.`);
    }
    const updated: FocusTask = {
      ...existing,
      completed: !existing.completed,
      updatedAt: new Date().toISOString(),
    };
    this.tasks.set(id, updated);
    return updated;
  }

  async deleteTask(id: string): Promise<void> {
    this.tasks.delete(id);
  }

  async getSessions(): Promise<FocusSession[]> {
    return Array.from(this.sessions.values());
  }

  async recordSession(draft: FocusSessionDraft): Promise<FocusSession | null> {
    for (const session of this.sessions.values()) {
      if (session.timerRunId === draft.timerRunId) {
        return null;
      }
    }
    const created = createSessionRecord(draft);
    this.sessions.set(created.id, created);
    return created;
  }

  async getGoal(dateKey: string): Promise<FocusDailyGoal | null> {
    return this.goals.get(dateKey) ?? null;
  }

  async getGoals(): Promise<FocusDailyGoal[]> {
    return Array.from(this.goals.values());
  }

  async importBackup(data: {
    tasks: readonly FocusTask[];
    sessions: readonly FocusSession[];
    goals: readonly FocusDailyGoal[];
  }) {
    const addedTaskIds: string[] = [];
    const addedSessionIds: string[] = [];
    const addedGoalIds: string[] = [];
    let skippedCount = 0;

    for (const t of data.tasks) {
      if (this.tasks.has(t.id)) skippedCount += 1;
      else {
        this.tasks.set(t.id, t);
        addedTaskIds.push(t.id);
      }
    }
    for (const s of data.sessions) {
      if (this.sessions.has(s.id)) skippedCount += 1;
      else {
        this.sessions.set(s.id, s);
        addedSessionIds.push(s.id);
      }
    }
    for (const g of data.goals) {
      if (this.goals.has(g.id)) skippedCount += 1;
      else {
        this.goals.set(g.id, g);
        addedGoalIds.push(g.id);
      }
    }

    return {
      addedCount:
        addedTaskIds.length + addedSessionIds.length + addedGoalIds.length,
      skippedCount,
      addedTaskIds,
      addedSessionIds,
      addedGoalIds,
    };
  }

  async rollbackImport(ids: {
    taskIds: readonly string[];
    sessionIds: readonly string[];
    goalIds: readonly string[];
  }): Promise<void> {
    for (const id of ids.taskIds) this.tasks.delete(id);
    for (const id of ids.sessionIds) this.sessions.delete(id);
    for (const id of ids.goalIds) this.goals.delete(id);
  }

  async saveGoal(
    dateKey: string,
    targetSessions: number,
    targetMinutes: number,
  ): Promise<FocusDailyGoal> {
    const goal = createGoalRecord(dateKey, targetSessions, targetMinutes);
    this.goals.set(dateKey, goal);
    return goal;
  }
}

const SETTINGS_KEY = 'devhub-focus-settings';
const ACTIVE_TIMER_KEY = 'devhub-focus-active-timer';

export function loadTimerSettings(): FocusTimerSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return DEFAULT_TIMER_SETTINGS;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      return validateTimerSettings(parsed as Partial<FocusTimerSettings>);
    }
  } catch {
    // Ignore storage read errors.
  }
  return DEFAULT_TIMER_SETTINGS;
}

export function saveTimerSettings(settings: FocusTimerSettings): void {
  try {
    window.localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify(validateTimerSettings(settings)),
    );
  } catch {
    // Ignore storage write errors.
  }
}

export function loadActiveTimerState(): ActiveTimerState | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_TIMER_KEY);
    if (!raw) {
      return null;
    }
    return validatePersistedTimerState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveActiveTimerState(state: ActiveTimerState): void {
  try {
    window.localStorage.setItem(ACTIVE_TIMER_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage write errors.
  }
}

export const focusRepository: FocusRepository = new IndexedDbFocusRepository();
