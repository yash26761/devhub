import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  focusRepository,
  loadActiveTimerState,
  loadTimerSettings,
  saveActiveTimerState,
  saveTimerSettings,
} from '../../repositories/focusRepository';
import type {
  ActiveTimerState,
  FocusDailyGoal,
  FocusMode,
  FocusSession,
  FocusTask,
  FocusTimerSettings,
} from '../../types/focus';
import {
  calculateDailyFocusSummary,
  computeRemainingSeconds,
  createIdleTimerState,
  DEFAULT_DAILY_GOAL,
  pauseTimerState,
  resetTimerState,
  sortSessionsRecentFirst,
  startTimerState,
  validateTimerSettings,
} from '../../utils/focusHelpers';
import { getLocalIsoDate } from '../../utils/projectHelpers';
import { Card } from '../Card';
import { EmptyState } from '../EmptyState';
import { NavIcon } from '../Icons';
import { ProgressBar } from '../ProgressBar';
import { FocusTimer } from './FocusTimer';
import styles from './FocusWorkspace.module.css';

interface BannerState {
  type: 'success' | 'error';
  text: string;
}

export function FocusWorkspaceView() {
  const [todayKey, setTodayKey] = useState(() => getLocalIsoDate());

  useEffect(() => {
    const id = window.setInterval(() => {
      const current = getLocalIsoDate();
      setTodayKey((prev) => (prev === current ? prev : current));
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);
  const [settings, setSettings] = useState<FocusTimerSettings>(loadTimerSettings);
  const [timer, setTimer] = useState<ActiveTimerState>(() => {
    const restored = loadActiveTimerState();
    return restored ?? createIdleTimerState('work', loadTimerSettings());
  });
  const [displaySeconds, setDisplaySeconds] = useState<number>(() => {
    const restored = loadActiveTimerState();
    if (restored) {
      return computeRemainingSeconds(restored, Date.now());
    }
    return loadTimerSettings().workMinutes * 60;
  });

  const [tasks, setTasks] = useState<FocusTask[]>([]);
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [goal, setGoal] = useState<FocusDailyGoal | null>(null);
  const [targetSessionsInput, setTargetSessionsInput] = useState(
    DEFAULT_DAILY_GOAL.targetSessions,
  );
  const [targetMinutesInput, setTargetMinutesInput] = useState(
    DEFAULT_DAILY_GOAL.targetMinutes,
  );

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [banner, setBanner] = useState<BannerState | null>(null);

  const recordedRunsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [loadedTasks, loadedSessions, loadedGoal] = await Promise.all([
          focusRepository.getTasks(),
          focusRepository.getSessions(),
          focusRepository.getGoal(todayKey),
        ]);
        if (!cancelled) {
          setTasks(loadedTasks);
          setSessions(loadedSessions);
          for (const s of loadedSessions) {
            recordedRunsRef.current.add(s.timerRunId);
          }
          setGoal(loadedGoal);
          if (loadedGoal) {
            setTargetSessionsInput(loadedGoal.targetSessions);
            setTargetMinutesInput(loadedGoal.targetMinutes);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setBanner({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : 'Failed to load Focus Workspace data from IndexedDB.',
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [todayKey]);

  useEffect(() => {
    saveActiveTimerState(timer);
  }, [timer]);

  const completeTimerRun = useCallback(
    async (completedTimer: ActiveTimerState) => {
      if (recordedRunsRef.current.has(completedTimer.timerRunId)) {
        return;
      }
      recordedRunsRef.current.add(completedTimer.timerRunId);

      const durationMinutes = Math.max(
        1,
        Math.round(completedTimer.durationSeconds / 60),
      );
      const task =
        completedTimer.taskId && completedTimer.taskTitle
          ? { id: completedTimer.taskId, title: completedTimer.taskTitle }
          : undefined;
      const nextIdle = createIdleTimerState(
        completedTimer.mode,
        settings,
        task,
      );
      setTimer(nextIdle);
      setDisplaySeconds(nextIdle.remainingSeconds);

      try {
        const saved = await focusRepository.recordSession({
          timerRunId: completedTimer.timerRunId,
          mode: completedTimer.mode,
          durationMinutes,
          taskId: completedTimer.taskId,
          taskTitle: completedTimer.taskTitle,
          dateKey: getLocalIsoDate(),
        });
        if (saved) {
          setSessions((prev) => [saved, ...prev]);
          setBanner({
            type: 'success',
            text:
              completedTimer.mode === 'work'
                ? `Completed ${durationMinutes}m focus session.`
                : `Completed ${durationMinutes}m break.`,
          });
        }
      } catch (err) {
        setBanner({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Failed to record completed session.',
        });
      }
    },
    [settings],
  );

  useEffect(() => {
    if (timer.status !== 'running') {
      return;
    }

    const syncTick = () => {
      const remaining = computeRemainingSeconds(timer, Date.now());
      setDisplaySeconds(remaining);
      if (remaining <= 0) {
        void completeTimerRun(timer);
      }
    };

    syncTick();
    const intervalId = window.setInterval(syncTick, 250);
    return () => window.clearInterval(intervalId);
  }, [timer, completeTimerRun]);

  const handleSwitchMode = (mode: FocusMode) => {
    if (timer.mode === mode) {
      return;
    }
    const task =
      timer.taskId && timer.taskTitle
        ? { id: timer.taskId, title: timer.taskTitle }
        : undefined;
    const next = createIdleTimerState(mode, settings, task);
    setTimer(next);
    setDisplaySeconds(next.remainingSeconds);
  };

  const handleStartOrResume = () => {
    const next = startTimerState(timer, Date.now());
    setTimer(next);
    setDisplaySeconds(computeRemainingSeconds(next, Date.now()));
  };

  const handlePause = () => {
    const next = pauseTimerState(timer, Date.now());
    setTimer(next);
    setDisplaySeconds(next.remainingSeconds);
  };

  const handleReset = () => {
    const next = resetTimerState(timer, settings);
    setTimer(next);
    setDisplaySeconds(next.remainingSeconds);
  };

  const handleUpdateSettings = (rawNext: FocusTimerSettings) => {
    const validated = validateTimerSettings(rawNext);
    setSettings(validated);
    saveTimerSettings(validated);

    if (timer.status === 'idle') {
      const task =
        timer.taskId && timer.taskTitle
          ? { id: timer.taskId, title: timer.taskTitle }
          : undefined;
      const next = createIdleTimerState(timer.mode, validated, task);
      setTimer(next);
      setDisplaySeconds(next.remainingSeconds);
    }
  };

  const handleSelectTask = (taskId: string) => {
    const chosen = tasks.find((t) => t.id === taskId);
    setTimer((prev) => ({
      ...prev,
      taskId: chosen?.id,
      taskTitle: chosen?.title,
    }));
  };

  const handleAddTask = async (event: FormEvent) => {
    event.preventDefault();
    if (!newTaskTitle.trim()) {
      return;
    }
    try {
      const created = await focusRepository.createTask(newTaskTitle);
      setTasks((prev) => [created, ...prev]);
      setNewTaskTitle('');
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create task.',
      });
    }
  };

  const handleToggleTask = async (taskId: string) => {
    try {
      const updated = await focusRepository.toggleTask(taskId);
      setTasks((prev) =>
        prev.map((t) => (t.id === updated.id ? updated : t)),
      );
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update task.',
      });
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await focusRepository.deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      if (timer.taskId === taskId) {
        setTimer((prev) => ({
          ...prev,
          taskId: undefined,
          taskTitle: undefined,
        }));
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete task.',
      });
    }
  };

  const handleSaveGoal = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const saved = await focusRepository.saveGoal(
        todayKey,
        targetSessionsInput,
        targetMinutesInput,
      );
      setGoal(saved);
      setTargetSessionsInput(saved.targetSessions);
      setTargetMinutesInput(saved.targetMinutes);
      setBanner({ type: 'success', text: 'Daily focus goal updated.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save goal.',
      });
    }
  };

  const dailySummary = useMemo(
    () => calculateDailyFocusSummary(sessions, goal, todayKey),
    [sessions, goal, todayKey],
  );

  const sortedSessions = useMemo(
    () => sortSessionsRecentFirst(sessions),
    [sessions],
  );

  const pendingTaskCount = tasks.filter((t) => !t.completed).length;
  const completedTaskCount = tasks.filter((t) => t.completed).length;

  return (
    <div className={styles.workspace}>
      <header className={styles.headerRow}>
        <div>
          <h2 className={styles.heading}>Focus Workspace</h2>
          <p className={styles.subheading}>
            Deep work timer, focus tasks, daily targets, and session history
            stored locally.
          </p>
        </div>
      </header>

      {banner && (
        <div
          role="status"
          className={
            banner.type === 'success' ? styles.bannerSuccess : styles.bannerError
          }
        >
          <span>{banner.text}</span>
          <button
            type="button"
            className={styles.dismissBtn}
            onClick={() => setBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {isLoading ? (
        <Card>
          <p className={styles.subheading}>Loading Focus Workspace...</p>
        </Card>
      ) : (
        <>
          <div className={styles.topGrid}>
            <FocusTimer
              timer={timer}
              displaySeconds={displaySeconds}
              settings={settings}
              tasks={tasks}
              onSwitchMode={handleSwitchMode}
              onStartOrResume={handleStartOrResume}
              onPause={handlePause}
              onReset={handleReset}
              onUpdateSettings={handleUpdateSettings}
              onSelectTask={handleSelectTask}
            />

            <Card
              title="Daily Goals"
              subtitle={`Today · ${todayKey}`}
            >
              <div className={styles.statRow}>
                <div className={styles.statTile}>
                  <span className={styles.label}>Today&apos;s Focus</span>
                  <span className={styles.statValue}>
                    {dailySummary.focusMinutes}m
                  </span>
                </div>
                <div className={styles.statTile}>
                  <span className={styles.label}>Completed Sessions</span>
                  <span className={styles.statValue}>
                    {dailySummary.completedWorkSessions}
                  </span>
                </div>
              </div>

              <div>
                <span
                  className={`${styles.badge} ${dailySummary.goalReached ? styles.badgeSuccess : styles.badgeAccent}`}
                >
                  {dailySummary.goalReached
                    ? 'Daily goals reached'
                    : 'In progress'}
                </span>
              </div>

              <div className={styles.progressBlock}>
                <div className={styles.progressMeta}>
                  <span>
                    Sessions: {dailySummary.completedWorkSessions} /{' '}
                    {dailySummary.targetSessions}
                  </span>
                  <span>{dailySummary.sessionProgressPercent}%</span>
                </div>
                <ProgressBar
                  value={dailySummary.sessionProgressPercent}
                  label="Daily focus sessions goal"
                />
              </div>

              <div className={styles.progressBlock}>
                <div className={styles.progressMeta}>
                  <span>
                    Minutes: {dailySummary.focusMinutes}m /{' '}
                    {dailySummary.targetMinutes}m
                  </span>
                  <span>{dailySummary.minutesProgressPercent}%</span>
                </div>
                <ProgressBar
                  value={dailySummary.minutesProgressPercent}
                  label="Daily focus minutes goal"
                />
              </div>

              <form onSubmit={handleSaveGoal} className={styles.settingsGrid}>
                <div className={styles.field}>
                  <label htmlFor="goal-sessions" className={styles.label}>
                    Target Sessions
                  </label>
                  <input
                    id="goal-sessions"
                    type="number"
                    min={1}
                    max={50}
                    className={styles.input}
                    value={targetSessionsInput}
                    onChange={(event) =>
                      setTargetSessionsInput(
                        Number.parseInt(event.target.value, 10) || 1,
                      )
                    }
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="goal-minutes" className={styles.label}>
                    Target Minutes
                  </label>
                  <input
                    id="goal-minutes"
                    type="number"
                    min={5}
                    max={1440}
                    className={styles.input}
                    value={targetMinutesInput}
                    onChange={(event) =>
                      setTargetMinutesInput(
                        Number.parseInt(event.target.value, 10) || 5,
                      )
                    }
                  />
                </div>
                <div>
                  <button type="submit" className={styles.secondaryBtn}>
                    Save Daily Goal
                  </button>
                </div>
              </form>
            </Card>
          </div>

          <div className={styles.lowerGrid}>
            <Card
              title="Focus Tasks"
              subtitle={`${pendingTaskCount} pending · ${completedTaskCount} completed`}
            >
              <form className={styles.taskForm} onSubmit={handleAddTask}>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Add a focus task..."
                  aria-label="New focus task"
                  value={newTaskTitle}
                  onChange={(event) => setNewTaskTitle(event.target.value)}
                />
                <button type="submit" className={styles.primaryBtn}>
                  Add
                </button>
              </form>

              {tasks.length === 0 ? (
                <EmptyState
                  icon={<NavIcon id="focus" size={18} />}
                  title="No focus tasks yet"
                  description="Add lightweight tasks to link with your focus sessions."
                />
              ) : (
                <div className={styles.list}>
                  {tasks.map((task) => (
                    <div key={task.id} className={styles.listRow}>
                      <label className={styles.taskCheckLabel}>
                        <input
                          type="checkbox"
                          checked={task.completed}
                          onChange={() => void handleToggleTask(task.id)}
                        />
                        <span
                          className={
                            task.completed ? styles.taskTitleDone : undefined
                          }
                        >
                          {task.title}
                        </span>
                      </label>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        aria-label={`Delete focus task ${task.title}`}
                        onClick={() => void handleDeleteTask(task.id)}
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Session History"
              subtitle={`${sortedSessions.length} recorded`}
            >
              {sortedSessions.length === 0 ? (
                <EmptyState
                  icon={<NavIcon id="focus" size={18} />}
                  title="No completed sessions yet"
                  description="Complete a focus or break timer to record it here."
                />
              ) : (
                <div className={styles.list}>
                  {sortedSessions.map((session) => (
                    <div key={session.id} className={styles.listRow}>
                      <div>
                        <div className={styles.sessionMeta}>
                          <span
                            className={`${styles.badge} ${session.mode === 'work' ? styles.badgeAccent : ''}`}
                          >
                            {session.mode === 'work' ? 'Focus' : 'Break'}
                          </span>
                          <span className={styles.badge}>
                            {session.durationMinutes}m
                          </span>
                          {session.taskTitle && (
                            <span className={styles.badge}>
                              {session.taskTitle}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className={styles.subheading}>
                        {new Date(session.completedAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
