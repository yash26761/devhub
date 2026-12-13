export type FocusMode = 'work' | 'break';

export type TimerStatus = 'idle' | 'running' | 'paused';

export interface FocusTimerSettings {
  workMinutes: number;
  breakMinutes: number;
}

export interface ActiveTimerState {
  timerRunId: string;
  mode: FocusMode;
  status: TimerStatus;
  durationSeconds: number;
  remainingSeconds: number;
  endTimeMs: number | null;
  taskId?: string;
  taskTitle?: string;
}

export interface FocusTask {
  id: string;
  title: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FocusDailyGoal {
  id: string; // YYYY-MM-DD
  targetSessions: number;
  targetMinutes: number;
  updatedAt: string;
}

export interface FocusSession {
  id: string;
  timerRunId: string;
  mode: FocusMode;
  durationMinutes: number;
  taskId?: string;
  taskTitle?: string;
  completedAt: string;
  dateKey: string; // YYYY-MM-DD
}

export interface FocusSessionDraft {
  timerRunId: string;
  mode: FocusMode;
  durationMinutes: number;
  taskId?: string;
  taskTitle?: string;
  completedAt?: string;
  dateKey?: string;
}
