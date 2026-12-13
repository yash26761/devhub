import { useEffect, useState } from 'react';
import { commandRepository } from '../repositories/commandRepository';
import { focusRepository } from '../repositories/focusRepository';
import { learningRepository } from '../repositories/learningRepository';
import { noteRepository } from '../repositories/noteRepository';
import { projectRepository } from '../repositories/projectRepository';
import { snippetRepository } from '../repositories/snippetRepository';
import type { NavItemId } from '../types/navigation';
import {
  loadDashboardSummary,
  type DashboardSummary,
} from '../utils/dashboardHelpers';
import { Card } from './Card';
import styles from './DashboardView.module.css';
import { EmptyState } from './EmptyState';
import { ArrowRightIcon, NavIcon } from './Icons';

interface DashboardViewProps {
  onNavigate: (id: NavItemId) => void;
}

interface QuickAction {
  id: NavItemId;
  label: string;
  hint: string;
}

const QUICK_ACTIONS: readonly QuickAction[] = [
  {
    id: 'toolkit',
    label: 'Developer Toolkit',
    hint: 'Format JSON, UUIDs, Base64, regex, and colors',
  },
  {
    id: 'code-vault',
    label: 'Code Vault',
    hint: 'Search and manage saved code snippets',
  },
  {
    id: 'command-center',
    label: 'Command Center',
    hint: 'Browse CLI references and custom commands',
  },
  {
    id: 'projects',
    label: 'Project Manager',
    hint: 'Track projects, tasks, and Kanban boards',
  },
];

function formatCurrentDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const [today] = useState(() => new Date());
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const result = await loadDashboardSummary({
        projects: projectRepository,
        snippets: snippetRepository,
        commands: commandRepository,
        focus: focusRepository,
        notes: noteRepository,
        learning: learningRepository,
      });
      if (!cancelled) {
        setSummary(result.summary);
        setErrors(result.errors);
        setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const formattedDate = formatCurrentDate(today);

  return (
    <div className={styles.dashboard}>
      <section className={styles.hero}>
        <div>
          <h2 className={styles.greeting}>Welcome to DEVHUB</h2>
          <p className={styles.subgreeting}>
            Live overview of your local projects, tasks, snippets, and commands.
          </p>
        </div>
        <time className={styles.dateBadge} dateTime={today.toISOString()}>
          {formattedDate}
        </time>
      </section>

      {errors.length > 0 && (
        <div role="status" className={styles.errorBanner}>
          Some local stores could not be loaded: {errors.join(' ')}
        </div>
      )}

      <section aria-label="Quick actions">
        <div className={styles.quickGrid}>
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.id}
              type="button"
              className={styles.quickAction}
              onClick={() => onNavigate(action.id)}
            >
              <div className={styles.quickTop}>
                <span className={styles.quickIcon}>
                  <NavIcon id={action.id} size={16} />
                </span>
                <ArrowRightIcon size={14} />
              </div>
              <div>
                <div className={styles.quickLabel}>{action.label}</div>
                <div className={styles.quickHint}>{action.hint}</div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {isLoading || !summary ? (
        <Card>
          <p className={styles.subgreeting}>Loading workspace overview...</p>
        </Card>
      ) : (
        <>
          <section aria-label="Workspace statistics">
            <div className={styles.overviewGrid}>
              <button
                type="button"
                className={styles.statCardBtn}
                onClick={() => onNavigate('projects')}
              >
                <div className={styles.statHeader}>
                  <span className={styles.statTitle}>Projects & Tasks</span>
                  <span className={styles.statModule}>Project Manager</span>
                </div>
                <div className={styles.metricValue}>{summary.totalProjects}</div>
                <p className={styles.metricCaption}>
                  {summary.activeProjects} active · {summary.completedTasks}{' '}
                  completed / {summary.pendingTasks} pending tasks
                </p>
              </button>

              <button
                type="button"
                className={styles.statCardBtn}
                onClick={() => onNavigate('code-vault')}
              >
                <div className={styles.statHeader}>
                  <span className={styles.statTitle}>Saved Snippets</span>
                  <span className={styles.statModule}>Code Vault</span>
                </div>
                <div className={styles.metricValue}>{summary.totalSnippets}</div>
                <p className={styles.metricCaption}>
                  {summary.favoriteSnippets} favorite snippet
                  {summary.favoriteSnippets === 1 ? '' : 's'} stored in IndexedDB
                </p>
              </button>

              <button
                type="button"
                className={styles.statCardBtn}
                onClick={() => onNavigate('command-center')}
              >
                <div className={styles.statHeader}>
                  <span className={styles.statTitle}>Custom Commands</span>
                  <span className={styles.statModule}>Command Center</span>
                </div>
                <div className={styles.metricValue}>
                  {summary.totalCustomCommands}
                </div>
                <p className={styles.metricCaption}>
                  {summary.favoriteCustomCommands} favorite custom command
                  {summary.favoriteCustomCommands === 1 ? '' : 's'}
                </p>
              </button>

              <button
                type="button"
                className={styles.statCardBtn}
                onClick={() => onNavigate('focus')}
              >
                <div className={styles.statHeader}>
                  <span className={styles.statTitle}>Focus Today</span>
                  <span className={styles.statModule}>Focus Workspace</span>
                </div>
                <div className={styles.metricValue}>
                  {summary.focusTodayMinutes}m
                </div>
                <p className={styles.metricCaption}>
                  {summary.focusTodaySessions}/{summary.focusTargetSessions}{' '}
                  sessions · {summary.focusMinutesProgressPercent}% of{' '}
                  {summary.focusTargetMinutes}m goal
                </p>
                <div className={styles.progressTrack}>
                  <div
                    className={styles.progressFill}
                    style={{ width: `${summary.focusMinutesProgressPercent}%` }}
                  />
                </div>
              </button>

              <button
                type="button"
                className={styles.statCardBtn}
                onClick={() => onNavigate('notes')}
              >
                <div className={styles.statHeader}>
                  <span className={styles.statTitle}>Developer Notes</span>
                  <span className={styles.statModule}>Notes</span>
                </div>
                <div className={styles.metricValue}>{summary.totalNotes}</div>
                <p className={styles.metricCaption}>
                  {summary.pinnedNotes} pinned · {summary.favoriteNotes}{' '}
                  favorite{summary.favoriteNotes === 1 ? '' : 's'}
                </p>
              </button>

              <button
                type="button"
                className={styles.statCardBtn}
                onClick={() => onNavigate('learning')}
              >
                <div className={styles.statHeader}>
                  <span className={styles.statTitle}>Learning Hub</span>
                  <span className={styles.statModule}>
                    {summary.learningStreakDays}d streak
                  </span>
                </div>
                <div className={styles.metricValue}>
                  {summary.learningTodayMinutes}m
                </div>
                <p className={styles.metricCaption}>
                  {summary.learningTotalPaths} paths ·{' '}
                  {summary.learningTotalCourses} courses ·{' '}
                  {summary.learningCompletedLessons} lessons done ·{' '}
                  {summary.learningTodayLessons}/
                  {summary.learningTargetLessons} today (
                  {summary.learningMinutesProgressPercent}%)
                </p>
                <div className={styles.progressTrack}>
                  <div
                    className={styles.progressFill}
                    style={{
                      width: `${summary.learningMinutesProgressPercent}%`,
                    }}
                  />
                </div>
              </button>
            </div>
          </section>

          <section className={styles.lowerGrid} aria-label="Recent projects and upcoming tasks">
            <Card title="Recent Projects" subtitle="Project Manager">
              {summary.recentProjects.length === 0 ? (
                <EmptyState
                  icon={<NavIcon id="projects" size={18} />}
                  title="No projects created yet"
                  description="Create a project in Project Manager to track milestones and task progress here."
                />
              ) : (
                <div className={styles.itemList}>
                  {summary.recentProjects.map(
                    ({ project, progress, overdueCount }) => (
                      <button
                        key={project.id}
                        type="button"
                        className={styles.itemRowBtn}
                        onClick={() => onNavigate('projects')}
                      >
                        <div className={styles.itemTop}>
                          <span className={styles.itemTitle}>
                            {project.title}
                          </span>
                          <span
                            className={`${styles.badge} ${styles.badgeAccent}`}
                          >
                            {project.status}
                          </span>
                        </div>
                        <div className={styles.badgeRow}>
                          <span className={styles.badge}>
                            {progress.completed}/{progress.total} tasks (
                            {progress.percentage}%)
                          </span>
                          {overdueCount > 0 && (
                            <span
                              className={`${styles.badge} ${styles.badgeOverdue}`}
                            >
                              {overdueCount} overdue
                            </span>
                          )}
                        </div>
                        <div className={styles.progressTrack}>
                          <div
                            className={styles.progressFill}
                            style={{ width: `${progress.percentage}%` }}
                          />
                        </div>
                      </button>
                    ),
                  )}
                </div>
              )}
            </Card>

            <Card title="Upcoming & Overdue Tasks" subtitle="Pending Work">
              {summary.upcomingTasks.length === 0 ? (
                <EmptyState
                  icon={<NavIcon id="focus" size={18} />}
                  title="No pending tasks"
                  description="Pending tasks with due dates and overdue alerts will appear here."
                />
              ) : (
                <div className={styles.itemList}>
                  {summary.upcomingTasks.map(
                    ({ task, projectTitle, isOverdue }) => (
                      <button
                        key={task.id}
                        type="button"
                        className={styles.itemRowBtn}
                        onClick={() => onNavigate('projects')}
                      >
                        <div className={styles.itemTop}>
                          <span className={styles.itemTitle}>{task.title}</span>
                          <span className={styles.badge}>{task.status}</span>
                        </div>
                        <div className={styles.badgeRow}>
                          <span className={styles.badge}>{projectTitle}</span>
                          <span className={styles.badge}>{task.priority}</span>
                          {task.dueDate && (
                            <span
                              className={`${styles.badge} ${isOverdue ? styles.badgeOverdue : ''}`}
                            >
                              {isOverdue
                                ? `Overdue · ${task.dueDate}`
                                : `Due ${task.dueDate}`}
                            </span>
                          )}
                        </div>
                      </button>
                    ),
                  )}
                </div>
              )}
            </Card>
          </section>

          <section className={styles.lowerGrid} aria-label="Recent snippets and notes">
            <Card title="Recently Added Snippets" subtitle="Code Vault">
              {summary.recentSnippets.length === 0 ? (
                <EmptyState
                  icon={<NavIcon id="code-vault" size={18} />}
                  title="No snippets saved yet"
                  description="Save reusable code snippets in Code Vault to access them quickly from your dashboard."
                />
              ) : (
                <div className={styles.itemList}>
                  {summary.recentSnippets.map((snippet) => (
                    <button
                      key={snippet.id}
                      type="button"
                      className={styles.itemRowBtn}
                      onClick={() => onNavigate('code-vault')}
                    >
                      <div className={styles.itemTop}>
                        <span className={styles.itemTitle}>
                          {snippet.title}
                        </span>
                        {snippet.isFavorite && (
                          <span aria-label="Favorite" title="Favorite">
                            ★
                          </span>
                        )}
                      </div>
                      <div className={styles.badgeRow}>
                        <span className={styles.badge}>{snippet.language}</span>
                        <span className={styles.badge}>{snippet.category}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Recently Updated Notes" subtitle="Developer Notes">
              {summary.recentNotes.length === 0 ? (
                <EmptyState
                  icon={<NavIcon id="notes" size={18} />}
                  title="No developer notes yet"
                  description="Write Markdown notes in Developer Notes to see your latest updates here."
                />
              ) : (
                <div className={styles.itemList}>
                  {summary.recentNotes.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      className={styles.itemRowBtn}
                      onClick={() => onNavigate('notes')}
                    >
                      <div className={styles.itemTop}>
                        <span className={styles.itemTitle}>{note.title}</span>
                        <span>
                          {note.isPinned ? '📌 ' : ''}
                          {note.isFavorite ? '★' : ''}
                        </span>
                      </div>
                      <div className={styles.badgeRow}>
                        <span className={styles.badge}>{note.folder}</span>
                        {note.tags.slice(0, 2).map((tag) => (
                          <span key={tag} className={styles.badge}>
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </section>

          <section aria-label="Recent learning activity">
            <Card title="Recent Learning Activity" subtitle="Learning Hub">
              {summary.recentStudyLogs.length === 0 ? (
                <EmptyState
                  icon={<NavIcon id="learning" size={18} />}
                  title="No study sessions logged yet"
                  description="Log actual study sessions in Learning Hub to track your daily progress and streak here."
                />
              ) : (
                <div className={styles.itemList}>
                  {summary.recentStudyLogs.map((log) => (
                    <button
                      key={log.id}
                      type="button"
                      className={styles.itemRowBtn}
                      onClick={() => onNavigate('learning')}
                    >
                      <div className={styles.itemTop}>
                        <span className={styles.itemTitle}>{log.topic}</span>
                        <span
                          className={`${styles.badge} ${styles.badgeAccent}`}
                        >
                          {log.minutes}m
                        </span>
                      </div>
                      <div className={styles.badgeRow}>
                        <span className={styles.badge}>{log.dateKey}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
