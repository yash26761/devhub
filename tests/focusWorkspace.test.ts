import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemoryFocusRepository } from '../src/repositories/focusRepository.ts';
import {
  calculateDailyFocusSummary,
  computeRemainingSeconds,
  createIdleTimerState,
  DEFAULT_TIMER_SETTINGS,
  formatCountdown,
  pauseTimerState,
  resetTimerState,
  sortSessionsRecentFirst,
  startTimerState,
  validatePersistedTimerState,
  validateTimerSettings,
} from '../src/utils/focusHelpers.ts';

test('Timer formatting and settings/state validation', () => {
  assert.equal(formatCountdown(1500), '25:00');
  assert.equal(formatCountdown(65), '01:05');
  assert.equal(formatCountdown(-4), '00:00');

  assert.deepEqual(validateTimerSettings(undefined), DEFAULT_TIMER_SETTINGS);
  assert.deepEqual(
    validateTimerSettings({ workMinutes: 0, breakMinutes: 999 }),
    { workMinutes: 1, breakMinutes: 60 },
  );
  assert.deepEqual(
    validateTimerSettings({ workMinutes: Number.NaN, breakMinutes: 10 }),
    { workMinutes: 25, breakMinutes: 10 },
  );

  assert.equal(validatePersistedTimerState(null), null);
  assert.equal(
    validatePersistedTimerState({
      timerRunId: 'run-1',
      mode: 'work',
      status: 'running',
      durationSeconds: 1500,
      remainingSeconds: 1500,
      endTimeMs: null,
    }),
    null,
  );
});

test('Timer state transitions and accurate remaining-time calculations', () => {
  const idle = createIdleTimerState('work', {
    workMinutes: 25,
    breakMinutes: 5,
  });
  assert.equal(idle.status, 'idle');
  assert.equal(idle.remainingSeconds, 1500);

  const started = startTimerState(idle, 100_000);
  assert.equal(started.status, 'running');
  assert.equal(started.endTimeMs, 1_600_000);

  // 10 seconds elapsed
  assert.equal(computeRemainingSeconds(started, 110_000), 1490);
  // Past end time clamps to 0
  assert.equal(computeRemainingSeconds(started, 1_700_000), 0);

  const paused = pauseTimerState(started, 110_000);
  assert.equal(paused.status, 'paused');
  assert.equal(paused.remainingSeconds, 1490);
  assert.equal(paused.endTimeMs, null);

  const resumed = startTimerState(paused, 200_000);
  assert.equal(resumed.status, 'running');
  assert.equal(resumed.endTimeMs, 200_000 + 1490 * 1000);

  const reset = resetTimerState(resumed, { workMinutes: 30, breakMinutes: 5 });
  assert.equal(reset.status, 'idle');
  assert.equal(reset.remainingSeconds, 1800);
  assert.notEqual(reset.timerRunId, idle.timerRunId);
});

test('No duplicate completed sessions for the same timerRunId', async () => {
  const repo = new InMemoryFocusRepository();
  const first = await repo.recordSession({
    timerRunId: 'run-abc',
    mode: 'work',
    durationMinutes: 25,
    dateKey: '2026-12-13',
  });
  assert.ok(first);

  const duplicate = await repo.recordSession({
    timerRunId: 'run-abc',
    mode: 'work',
    durationMinutes: 25,
    dateKey: '2026-12-13',
  });
  assert.equal(duplicate, null);
  assert.equal((await repo.getSessions()).length, 1);
});

test('Focus task CRUD and taskTitle snapshot preservation after task deletion', async () => {
  const repo = new InMemoryFocusRepository();
  await assert.rejects(() => repo.createTask('   '));

  const task = await repo.createTask('Write Phase 3B tests');
  assert.equal(task.completed, false);

  const toggled = await repo.toggleTask(task.id);
  assert.equal(toggled.completed, true);

  const recorded = await repo.recordSession({
    timerRunId: 'run-task-1',
    mode: 'work',
    durationMinutes: 25,
    taskId: task.id,
    taskTitle: task.title,
    dateKey: '2026-12-13',
  });
  assert.equal(recorded?.taskTitle, 'Write Phase 3B tests');

  await repo.deleteTask(task.id);
  assert.equal((await repo.getTasks()).length, 0);

  const sessions = await repo.getSessions();
  assert.equal(sessions[0]?.taskTitle, 'Write Phase 3B tests');
});

test('Daily goal progress counts only completed work sessions, not break sessions', async () => {
  const repo = new InMemoryFocusRepository();
  const goal = await repo.saveGoal('2026-12-13', 2, 50);

  await repo.recordSession({
    timerRunId: 'run-w1',
    mode: 'work',
    durationMinutes: 25,
    completedAt: '2026-12-13T10:00:00.000Z',
    dateKey: '2026-12-13',
  });
  await repo.recordSession({
    timerRunId: 'run-b1',
    mode: 'break',
    durationMinutes: 5,
    completedAt: '2026-12-13T10:05:00.000Z',
    dateKey: '2026-12-13',
  });

  const midSummary = calculateDailyFocusSummary(
    await repo.getSessions(),
    goal,
    '2026-12-13',
  );
  assert.equal(midSummary.completedWorkSessions, 1);
  assert.equal(midSummary.focusMinutes, 25);
  assert.equal(midSummary.sessionProgressPercent, 50);
  assert.equal(midSummary.minutesProgressPercent, 50);
  assert.equal(midSummary.goalReached, false);

  await repo.recordSession({
    timerRunId: 'run-w2',
    mode: 'work',
    durationMinutes: 25,
    completedAt: '2026-12-13T10:35:00.000Z',
    dateKey: '2026-12-13',
  });

  const sorted = sortSessionsRecentFirst(await repo.getSessions());
  assert.equal(sorted[0]?.timerRunId, 'run-w2');

  const doneSummary = calculateDailyFocusSummary(sorted, goal, '2026-12-13');
  assert.equal(doneSummary.completedWorkSessions, 2);
  assert.equal(doneSummary.focusMinutes, 50);
  assert.equal(doneSummary.goalReached, true);
});
