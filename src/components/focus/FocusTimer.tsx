import type {
  ActiveTimerState,
  FocusMode,
  FocusTask,
  FocusTimerSettings,
} from '../../types/focus';
import { formatCountdown } from '../../utils/focusHelpers';
import { Card } from '../Card';
import styles from './FocusWorkspace.module.css';

interface FocusTimerProps {
  timer: ActiveTimerState;
  displaySeconds: number;
  settings: FocusTimerSettings;
  tasks: readonly FocusTask[];
  onSwitchMode: (mode: FocusMode) => void;
  onStartOrResume: () => void;
  onPause: () => void;
  onReset: () => void;
  onUpdateSettings: (next: FocusTimerSettings) => void;
  onSelectTask: (taskId: string) => void;
}

export function FocusTimer({
  timer,
  displaySeconds,
  settings,
  tasks,
  onSwitchMode,
  onStartOrResume,
  onPause,
  onReset,
  onUpdateSettings,
  onSelectTask,
}: FocusTimerProps) {
  const isRunning = timer.status === 'running';
  const isPaused = timer.status === 'paused';

  const handleWorkMinutesChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      return;
    }
    onUpdateSettings({ ...settings, workMinutes: parsed });
  };

  const handleBreakMinutesChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      return;
    }
    onUpdateSettings({ ...settings, breakMinutes: parsed });
  };

  return (
    <Card
      title="Focus Timer"
      subtitle={
        timer.mode === 'work'
          ? 'Counts toward daily focus goals'
          : 'Break interval (excluded from goals)'
      }
    >
      <div className={styles.modeBar} role="group" aria-label="Timer mode">
        <button
          type="button"
          className={`${styles.modeBtn} ${timer.mode === 'work' ? styles.modeBtnActive : ''}`}
          aria-pressed={timer.mode === 'work'}
          onClick={() => onSwitchMode('work')}
        >
          Focus ({settings.workMinutes}m)
        </button>
        <button
          type="button"
          className={`${styles.modeBtn} ${timer.mode === 'break' ? styles.modeBtnActive : ''}`}
          aria-pressed={timer.mode === 'break'}
          onClick={() => onSwitchMode('break')}
        >
          Break ({settings.breakMinutes}m)
        </button>
      </div>

      <div className={styles.timerDisplay}>
        <div
          className={styles.countdown}
          role="timer"
          aria-live="off"
          aria-label="Remaining time"
        >
          {formatCountdown(displaySeconds)}
        </div>
        <div className={styles.timerMeta}>
          {timer.status === 'running'
            ? timer.mode === 'work'
              ? 'Focus session in progress'
              : 'Break in progress'
            : timer.status === 'paused'
              ? 'Paused'
              : 'Ready to start'}
          {timer.taskTitle ? ` · ${timer.taskTitle}` : ''}
        </div>

        <div className={styles.controlsRow}>
          {!isRunning ? (
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={onStartOrResume}
            >
              {isPaused ? 'Resume' : 'Start'}
            </button>
          ) : (
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={onPause}
            >
              Pause
            </button>
          )}
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={onReset}
          >
            Reset
          </button>
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor="focus-active-task" className={styles.label}>
          Active Focus Task (optional)
        </label>
        <select
          id="focus-active-task"
          className={styles.select}
          value={timer.taskId ?? ''}
          onChange={(event) => onSelectTask(event.target.value)}
        >
          <option value="">No task selected</option>
          {tasks.map((task) => (
            <option key={task.id} value={task.id}>
              {task.completed ? `[Done] ${task.title}` : task.title}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.settingsGrid}>
        <div className={styles.field}>
          <label htmlFor="focus-work-min" className={styles.label}>
            Focus Duration (min)
          </label>
          <input
            id="focus-work-min"
            type="number"
            min={1}
            max={120}
            className={styles.input}
            value={settings.workMinutes}
            onChange={(event) => handleWorkMinutesChange(event.target.value)}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="focus-break-min" className={styles.label}>
            Break Duration (min)
          </label>
          <input
            id="focus-break-min"
            type="number"
            min={1}
            max={60}
            className={styles.input}
            value={settings.breakMinutes}
            onChange={(event) => handleBreakMinutesChange(event.target.value)}
          />
        </div>
      </div>
    </Card>
  );
}
