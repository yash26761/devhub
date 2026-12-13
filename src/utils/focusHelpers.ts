import type {
  ActiveTimerState,
  FocusDailyGoal,
  FocusMode,
  FocusSession,
  FocusTimerSettings,
} from '../types/focus';
import { getLocalIsoDate } from './projectHelpers.ts';

export const DEFAULT_TIMER_SETTINGS: FocusTimerSettings = {
  workMinutes: 25,
  breakMinutes: 5,
};

export const DEFAULT_DAILY_GOAL = {
  targetSessions: 4,
  targetMinutes: 100,
};

export function clampDurationMinutes(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function validateTimerSettings(
  raw: Partial<FocusTimerSettings> | null | undefined,
): FocusTimerSettings {
  return {
    workMinutes: clampDurationMinutes(
      raw?.workMinutes ?? DEFAULT_TIMER_SETTINGS.workMinutes,
      1,
      120,
      DEFAULT_TIMER_SETTINGS.workMinutes,
    ),
    breakMinutes: clampDurationMinutes(
      raw?.breakMinutes ?? DEFAULT_TIMER_SETTINGS.breakMinutes,
      1,
      60,
      DEFAULT_TIMER_SETTINGS.breakMinutes,
    ),
  };
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function createTimerRunId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `run-${globalThis.crypto.randomUUID()}`;
  }
  return `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createIdleTimerState(
  mode: FocusMode,
  settings: FocusTimerSettings,
  task?: { id: string; title: string },
): ActiveTimerState {
  const minutes =
    mode === 'work' ? settings.workMinutes : settings.breakMinutes;
  const durationSeconds = minutes * 60;
  return {
    timerRunId: createTimerRunId(),
    mode,
    status: 'idle',
    durationSeconds,
    remainingSeconds: durationSeconds,
    endTimeMs: null,
    taskId: task?.id,
    taskTitle: task?.title,
  };
}

export function computeRemainingSeconds(
  state: ActiveTimerState,
  nowMs: number,
): number {
  if (state.status === 'running' && state.endTimeMs !== null) {
    return Math.max(0, Math.ceil((state.endTimeMs - nowMs) / 1000));
  }
  return Math.max(0, state.remainingSeconds);
}

export function startTimerState(
  state: ActiveTimerState,
  nowMs: number,
): ActiveTimerState {
  if (state.status === 'running') {
    return state;
  }
  const baseSeconds =
    state.remainingSeconds > 0 ? state.remainingSeconds : state.durationSeconds;
  return {
    ...state,
    status: 'running',
    remainingSeconds: baseSeconds,
    endTimeMs: nowMs + baseSeconds * 1000,
  };
}

export function pauseTimerState(
  state: ActiveTimerState,
  nowMs: number,
): ActiveTimerState {
  if (state.status !== 'running') {
    return state;
  }
  const remaining = computeRemainingSeconds(state, nowMs);
  return {
    ...state,
    status: 'paused',
    remainingSeconds: remaining,
    endTimeMs: null,
  };
}

export function resetTimerState(
  state: ActiveTimerState,
  settings: FocusTimerSettings,
): ActiveTimerState {
  const task =
    state.taskId && state.taskTitle
      ? { id: state.taskId, title: state.taskTitle }
      : undefined;
  return createIdleTimerState(state.mode, settings, task);
}

export function validatePersistedTimerState(
  raw: unknown,
): ActiveTimerState | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const r = raw as Record<string, unknown>;
  const validMode = r.mode === 'work' || r.mode === 'break';
  const validStatus =
    r.status === 'idle' || r.status === 'running' || r.status === 'paused';
  if (
    typeof r.timerRunId !== 'string' ||
    !r.timerRunId ||
    !validMode ||
    !validStatus ||
    typeof r.durationSeconds !== 'number' ||
    !Number.isFinite(r.durationSeconds) ||
    r.durationSeconds <= 0 ||
    typeof r.remainingSeconds !== 'number' ||
    !Number.isFinite(r.remainingSeconds) ||
    r.remainingSeconds < 0
  ) {
    return null;
  }

  const endTimeMs =
    r.endTimeMs === null ||
    (typeof r.endTimeMs === 'number' && Number.isFinite(r.endTimeMs))
      ? r.endTimeMs
      : null;

  if (r.status === 'running' && endTimeMs === null) {
    return null;
  }

  return {
    timerRunId: r.timerRunId,
    mode: r.mode as FocusMode,
    status: r.status as ActiveTimerState['status'],
    durationSeconds: Math.round(r.durationSeconds),
    remainingSeconds: Math.round(r.remainingSeconds),
    endTimeMs,
    taskId: typeof r.taskId === 'string' ? r.taskId : undefined,
    taskTitle: typeof r.taskTitle === 'string' ? r.taskTitle : undefined,
  };
}

export interface DailyFocusSummary {
  dateKey: string;
  completedWorkSessions: number;
  focusMinutes: number;
  targetSessions: number;
  targetMinutes: number;
  sessionProgressPercent: number;
  minutesProgressPercent: number;
  goalReached: boolean;
}

export function calculateDailyFocusSummary(
  sessions: readonly FocusSession[],
  goal: FocusDailyGoal | null,
  dateKey = getLocalIsoDate(),
): DailyFocusSummary {
  const workSessionsToday = sessions.filter(
    (s) => s.dateKey === dateKey && s.mode === 'work',
  );
  const completedWorkSessions = workSessionsToday.length;
  const focusMinutes = workSessionsToday.reduce(
    (sum, s) => sum + s.durationMinutes,
    0,
  );

  const targetSessions = clampDurationMinutes(
    goal?.targetSessions ?? DEFAULT_DAILY_GOAL.targetSessions,
    1,
    50,
    DEFAULT_DAILY_GOAL.targetSessions,
  );
  const targetMinutes = clampDurationMinutes(
    goal?.targetMinutes ?? DEFAULT_DAILY_GOAL.targetMinutes,
    5,
    1440,
    DEFAULT_DAILY_GOAL.targetMinutes,
  );

  const sessionProgressPercent = Math.min(
    100,
    Math.round((completedWorkSessions / targetSessions) * 100),
  );
  const minutesProgressPercent = Math.min(
    100,
    Math.round((focusMinutes / targetMinutes) * 100),
  );

  return {
    dateKey,
    completedWorkSessions,
    focusMinutes,
    targetSessions,
    targetMinutes,
    sessionProgressPercent,
    minutesProgressPercent,
    goalReached:
      completedWorkSessions >= targetSessions && focusMinutes >= targetMinutes,
  };
}

export function sortSessionsRecentFirst(
  sessions: readonly FocusSession[],
): FocusSession[] {
  return [...sessions].sort((a, b) =>
    b.completedAt.localeCompare(a.completedAt),
  );
}
