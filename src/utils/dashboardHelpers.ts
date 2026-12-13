import type { CommandRepository } from '../repositories/commandRepository';
import type { FocusRepository } from '../repositories/focusRepository';
import type { LearningRepository } from '../repositories/learningRepository';
import type { NoteRepository } from '../repositories/noteRepository';
import type { ProjectRepository } from '../repositories/projectRepository';
import type { SnippetRepository } from '../repositories/snippetRepository';
import type { CustomCommand } from '../types/command';
import type { FocusDailyGoal, FocusSession } from '../types/focus';
import type {
  Course,
  LearningDailyGoal,
  LearningPath,
  LearningStudyLog,
  Lesson,
} from '../types/learning';
import type { DeveloperNote } from '../types/note';
import type { Project, ProjectTask } from '../types/project';
import type { CodeSnippet } from '../types/snippet';
import { calculateDailyFocusSummary } from './focusHelpers.ts';
import { calculateDailyLearningSummary } from './learningHelpers.ts';
import {
  calculateProjectProgress,
  getLocalIsoDate,
  isTaskOverdue,
  type ProjectProgress,
} from './projectHelpers.ts';

export interface DashboardProjectItem {
  project: Project;
  progress: ProjectProgress;
  overdueCount: number;
}

export interface DashboardTaskItem {
  task: ProjectTask;
  projectTitle: string;
  isOverdue: boolean;
}

export interface DashboardSummary {
  totalProjects: number;
  activeProjects: number;
  completedTasks: number;
  pendingTasks: number;
  totalSnippets: number;
  favoriteSnippets: number;
  totalCustomCommands: number;
  favoriteCustomCommands: number;
  focusTodaySessions: number;
  focusTodayMinutes: number;
  focusTargetSessions: number;
  focusTargetMinutes: number;
  focusSessionProgressPercent: number;
  focusMinutesProgressPercent: number;
  focusGoalReached: boolean;
  totalNotes: number;
  favoriteNotes: number;
  pinnedNotes: number;
  learningTotalPaths: number;
  learningTotalCourses: number;
  learningCompletedLessons: number;
  learningStreakDays: number;
  learningTodayMinutes: number;
  learningTodayLessons: number;
  learningTargetLessons: number;
  learningTargetMinutes: number;
  learningLessonProgressPercent: number;
  learningMinutesProgressPercent: number;
  recentProjects: DashboardProjectItem[];
  upcomingTasks: DashboardTaskItem[];
  recentSnippets: CodeSnippet[];
  recentNotes: DeveloperNote[];
  recentStudyLogs: LearningStudyLog[];
}

export interface DashboardLoadResult {
  summary: DashboardSummary;
  errors: string[];
}

export function buildDashboardSummary(
  projects: readonly Project[],
  tasks: readonly ProjectTask[],
  snippets: readonly CodeSnippet[],
  customCommands: readonly CustomCommand[],
  todayIsoDate = getLocalIsoDate(),
  focusSessions: readonly FocusSession[] = [],
  focusGoal: FocusDailyGoal | null = null,
  notes: readonly DeveloperNote[] = [],
  learningData: {
    paths: readonly LearningPath[];
    courses: readonly Course[];
    lessons: readonly Lesson[];
    studyLogs: readonly LearningStudyLog[];
    goal: LearningDailyGoal | null;
  } = {
    paths: [],
    courses: [],
    lessons: [],
    studyLogs: [],
    goal: null,
  },
): DashboardSummary {
  const activeProjects = projects.filter((p) => p.status === 'Active').length;
  const completedTasks = tasks.filter((t) => t.status === 'Done').length;
  const pendingTaskList = tasks.filter((t) => t.status !== 'Done');

  const projectById = new Map(projects.map((p) => [p.id, p]));

  const recentProjects: DashboardProjectItem[] = [...projects]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 4)
    .map((project) => {
      const projectTasks = tasks.filter((t) => t.projectId === project.id);
      return {
        project,
        progress: calculateProjectProgress(projectTasks),
        overdueCount: projectTasks.filter((t) => isTaskOverdue(t, todayIsoDate))
          .length,
      };
    });

  const upcomingTasks: DashboardTaskItem[] = [...pendingTaskList]
    .sort((a, b) => {
      const aOver = isTaskOverdue(a, todayIsoDate);
      const bOver = isTaskOverdue(b, todayIsoDate);
      if (aOver !== bOver) {
        return aOver ? -1 : 1;
      }
      if (a.dueDate && b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.dueDate && !b.dueDate) {
        return -1;
      }
      if (!a.dueDate && b.dueDate) {
        return 1;
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    })
    .slice(0, 5)
    .map((task) => ({
      task,
      projectTitle: projectById.get(task.projectId)?.title ?? 'Unknown Project',
      isOverdue: isTaskOverdue(task, todayIsoDate),
    }));

  const recentSnippets = [...snippets]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4);

  const recentNotes = [...notes]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 4);

  const focusSummary = calculateDailyFocusSummary(
    focusSessions,
    focusGoal,
    todayIsoDate,
  );

  const learningSummary = calculateDailyLearningSummary(
    learningData.lessons,
    learningData.studyLogs,
    learningData.goal,
    todayIsoDate,
  );

  const recentStudyLogs = [...learningData.studyLogs]
    .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))
    .slice(0, 4);

  return {
    totalProjects: projects.length,
    activeProjects,
    completedTasks,
    pendingTasks: pendingTaskList.length,
    totalSnippets: snippets.length,
    favoriteSnippets: snippets.filter((s) => s.isFavorite).length,
    totalCustomCommands: customCommands.length,
    favoriteCustomCommands: customCommands.filter((c) => c.isFavorite).length,
    focusTodaySessions: focusSummary.completedWorkSessions,
    focusTodayMinutes: focusSummary.focusMinutes,
    focusTargetSessions: focusSummary.targetSessions,
    focusTargetMinutes: focusSummary.targetMinutes,
    focusSessionProgressPercent: focusSummary.sessionProgressPercent,
    focusMinutesProgressPercent: focusSummary.minutesProgressPercent,
    focusGoalReached: focusSummary.goalReached,
    totalNotes: notes.length,
    favoriteNotes: notes.filter((n) => n.isFavorite).length,
    pinnedNotes: notes.filter((n) => n.isPinned).length,
    learningTotalPaths: learningData.paths.length,
    learningTotalCourses: learningData.courses.length,
    learningCompletedLessons: learningData.lessons.filter(
      (l) => l.status === 'Completed',
    ).length,
    learningStreakDays: learningSummary.streakDays,
    learningTodayMinutes: learningSummary.studyMinutesToday,
    learningTodayLessons: learningSummary.completedLessonsToday,
    learningTargetLessons: learningSummary.targetLessons,
    learningTargetMinutes: learningSummary.targetMinutes,
    learningLessonProgressPercent: learningSummary.lessonProgressPercent,
    learningMinutesProgressPercent: learningSummary.minutesProgressPercent,
    recentProjects,
    upcomingTasks,
    recentSnippets,
    recentNotes,
    recentStudyLogs,
  };
}

export interface DashboardRepositories {
  projects: Pick<ProjectRepository, 'getAllProjects' | 'getAllTasks'>;
  snippets: Pick<SnippetRepository, 'getAll'>;
  commands: Pick<CommandRepository, 'getAll'>;
  focus?: Pick<FocusRepository, 'getSessions' | 'getGoal'>;
  notes?: Pick<NoteRepository, 'getAll'>;
  learning?: Pick<
    LearningRepository,
    'getPaths' | 'getCourses' | 'getLessons' | 'getStudyLogs' | 'getGoal'
  >;
}

export async function loadDashboardSummary(
  repos: DashboardRepositories,
  todayIsoDate = getLocalIsoDate(),
): Promise<DashboardLoadResult> {
  const [
    projectsRes,
    tasksRes,
    snippetsRes,
    commandsRes,
    focusSessionsRes,
    focusGoalRes,
    notesRes,
    lPathsRes,
    lCoursesRes,
    lLessonsRes,
    lLogsRes,
    lGoalRes,
  ] = await Promise.allSettled([
    repos.projects.getAllProjects(),
    repos.projects.getAllTasks(),
    repos.snippets.getAll(),
    repos.commands.getAll(),
    repos.focus ? repos.focus.getSessions() : Promise.resolve([]),
    repos.focus ? repos.focus.getGoal(todayIsoDate) : Promise.resolve(null),
    repos.notes ? repos.notes.getAll() : Promise.resolve([]),
    repos.learning ? repos.learning.getPaths() : Promise.resolve([]),
    repos.learning ? repos.learning.getCourses() : Promise.resolve([]),
    repos.learning ? repos.learning.getLessons() : Promise.resolve([]),
    repos.learning ? repos.learning.getStudyLogs() : Promise.resolve([]),
    repos.learning
      ? repos.learning.getGoal(todayIsoDate)
      : Promise.resolve(null),
  ]);

  const errors: string[] = [];

  const projects =
    projectsRes.status === 'fulfilled'
      ? projectsRes.value
      : (errors.push(
          projectsRes.reason instanceof Error
            ? projectsRes.reason.message
            : 'Failed to load projects.',
        ),
        []);

  const tasks =
    tasksRes.status === 'fulfilled'
      ? tasksRes.value
      : (errors.push(
          tasksRes.reason instanceof Error
            ? tasksRes.reason.message
            : 'Failed to load tasks.',
        ),
        []);

  const snippets =
    snippetsRes.status === 'fulfilled'
      ? snippetsRes.value
      : (errors.push(
          snippetsRes.reason instanceof Error
            ? snippetsRes.reason.message
            : 'Failed to load snippets.',
        ),
        []);

  const customCommands =
    commandsRes.status === 'fulfilled'
      ? commandsRes.value
      : (errors.push(
          commandsRes.reason instanceof Error
            ? commandsRes.reason.message
            : 'Failed to load custom commands.',
        ),
        []);

  const focusSessions =
    focusSessionsRes.status === 'fulfilled'
      ? focusSessionsRes.value
      : (errors.push(
          focusSessionsRes.reason instanceof Error
            ? focusSessionsRes.reason.message
            : 'Failed to load focus sessions.',
        ),
        []);

  const focusGoal =
    focusGoalRes.status === 'fulfilled'
      ? focusGoalRes.value
      : (errors.push(
          focusGoalRes.reason instanceof Error
            ? focusGoalRes.reason.message
            : 'Failed to load focus goal.',
        ),
        null);

  const notes =
    notesRes.status === 'fulfilled'
      ? notesRes.value
      : (errors.push(
          notesRes.reason instanceof Error
            ? notesRes.reason.message
            : 'Failed to load developer notes.',
        ),
        []);

  const lPaths =
    lPathsRes.status === 'fulfilled'
      ? lPathsRes.value
      : (errors.push(
          lPathsRes.reason instanceof Error
            ? lPathsRes.reason.message
            : 'Failed to load learning paths.',
        ),
        []);

  const lCourses =
    lCoursesRes.status === 'fulfilled'
      ? lCoursesRes.value
      : (errors.push(
          lCoursesRes.reason instanceof Error
            ? lCoursesRes.reason.message
            : 'Failed to load learning courses.',
        ),
        []);

  const lLessons =
    lLessonsRes.status === 'fulfilled'
      ? lLessonsRes.value
      : (errors.push(
          lLessonsRes.reason instanceof Error
            ? lLessonsRes.reason.message
            : 'Failed to load learning lessons.',
        ),
        []);

  const lLogs =
    lLogsRes.status === 'fulfilled'
      ? lLogsRes.value
      : (errors.push(
          lLogsRes.reason instanceof Error
            ? lLogsRes.reason.message
            : 'Failed to load learning study logs.',
        ),
        []);

  const lGoal =
    lGoalRes.status === 'fulfilled'
      ? lGoalRes.value
      : (errors.push(
          lGoalRes.reason instanceof Error
            ? lGoalRes.reason.message
            : 'Failed to load learning daily goal.',
        ),
        null);

  return {
    summary: buildDashboardSummary(
      projects,
      tasks,
      snippets,
      customCommands,
      todayIsoDate,
      focusSessions,
      focusGoal,
      notes,
      {
        paths: lPaths,
        courses: lCourses,
        lessons: lLessons,
        studyLogs: lLogs,
        goal: lGoal,
      },
    ),
    errors,
  };
}
