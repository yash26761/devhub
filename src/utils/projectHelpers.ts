import type {
  Project,
  ProjectBackupPayload,
  ProjectStatus,
  ProjectTask,
  TaskPriority,
  TaskStatus,
} from '../types/project';

export const PROJECT_STATUSES: readonly ProjectStatus[] = [
  'Planning',
  'Active',
  'On Hold',
  'Completed',
];

export const TASK_PRIORITIES: readonly TaskPriority[] = [
  'Low',
  'Medium',
  'High',
  'Urgent',
];

export const TASK_STATUSES: readonly TaskStatus[] = [
  'Todo',
  'In Progress',
  'Review',
  'Done',
];

export interface ProjectProgress {
  total: number;
  completed: number;
  percentage: number;
}

export function calculateProjectProgress(
  tasks: readonly ProjectTask[],
): ProjectProgress {
  const total = tasks.length;
  if (total === 0) {
    return { total: 0, completed: 0, percentage: 0 };
  }
  const completed = tasks.filter((task) => task.status === 'Done').length;
  return {
    total,
    completed,
    percentage: Math.round((completed / total) * 100),
  };
}

export function getLocalIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isTaskOverdue(
  task: Pick<ProjectTask, 'dueDate' | 'status'>,
  todayIsoDate = getLocalIsoDate(),
): boolean {
  if (!task.dueDate || task.status === 'Done') {
    return false;
  }
  return task.dueDate < todayIsoDate;
}

export function filterProjects(
  projects: readonly Project[],
  query: string,
  statusFilter: string,
): Project[] {
  const q = query.trim().toLowerCase();
  return [...projects]
    .filter((project) => {
      if (statusFilter !== 'all' && project.status !== statusFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      const inTitle = project.title.toLowerCase().includes(q);
      const inDesc = project.description.toLowerCase().includes(q);
      const inTags = project.tags.some((t) => t.toLowerCase().includes(q));
      return inTitle || inDesc || inTags;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export interface TaskFilterOptions {
  query: string;
  status: string;
  priority: string;
  projectId?: string;
}

export function filterTasks(
  tasks: readonly ProjectTask[],
  filter: TaskFilterOptions,
): ProjectTask[] {
  const q = filter.query.trim().toLowerCase();
  return [...tasks]
    .filter((task) => {
      if (filter.projectId && task.projectId !== filter.projectId) {
        return false;
      }
      if (filter.status !== 'all' && task.status !== filter.status) {
        return false;
      }
      if (filter.priority !== 'all' && task.priority !== filter.priority) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        task.title.toLowerCase().includes(q) ||
        task.description.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function serializeProjectBackup(
  projects: readonly Project[],
  tasks: readonly ProjectTask[],
): string {
  const payload: ProjectBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    projects: [...projects],
    tasks: [...tasks],
  };
  return JSON.stringify(payload, null, 2);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string';
}

function isValidProject(value: unknown): value is Project {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const r = value as Record<string, unknown>;
  return (
    isNonEmptyString(r.id) &&
    isNonEmptyString(r.title) &&
    typeof r.description === 'string' &&
    typeof r.status === 'string' &&
    (PROJECT_STATUSES as readonly string[]).includes(r.status) &&
    isOptionalString(r.startDate) &&
    isOptionalString(r.targetDate) &&
    Array.isArray(r.tags) &&
    r.tags.every((t) => typeof t === 'string') &&
    isNonEmptyString(r.createdAt) &&
    isNonEmptyString(r.updatedAt)
  );
}

function isValidTask(value: unknown): value is ProjectTask {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const r = value as Record<string, unknown>;
  return (
    isNonEmptyString(r.id) &&
    isNonEmptyString(r.projectId) &&
    isNonEmptyString(r.title) &&
    typeof r.description === 'string' &&
    typeof r.priority === 'string' &&
    (TASK_PRIORITIES as readonly string[]).includes(r.priority) &&
    typeof r.status === 'string' &&
    (TASK_STATUSES as readonly string[]).includes(r.status) &&
    isOptionalString(r.dueDate) &&
    isNonEmptyString(r.createdAt) &&
    isNonEmptyString(r.updatedAt)
  );
}

export type ProjectBackupParseResult =
  | { ok: true; projects: Project[]; tasks: ProjectTask[] }
  | { ok: false; error: string };

export function validateProjectBackupObject(
  parsed: unknown,
): ProjectBackupParseResult {
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (
    obj.version !== 1 ||
    !Array.isArray(obj.projects) ||
    !Array.isArray(obj.tasks)
  ) {
    return {
      ok: false,
      error:
        'Unsupported backup format. Expected version 1 with projects and tasks arrays.',
    };
  }

  const projects: Project[] = [];
  const projectIds = new Set<string>();
  for (let i = 0; i < obj.projects.length; i += 1) {
    const item = obj.projects[i];
    if (!isValidProject(item)) {
      return {
        ok: false,
        error: `Invalid project entry at index ${i}. Import aborted.`,
      };
    }
    projectIds.add(item.id);
    projects.push({
      id: item.id,
      title: item.title,
      description: item.description,
      status: item.status,
      startDate: item.startDate,
      targetDate: item.targetDate,
      tags: [...item.tags],
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }

  const tasks: ProjectTask[] = [];
  for (let i = 0; i < obj.tasks.length; i += 1) {
    const item = obj.tasks[i];
    if (!isValidTask(item)) {
      return {
        ok: false,
        error: `Invalid task entry at index ${i}. Import aborted.`,
      };
    }
    if (!projectIds.has(item.projectId)) {
      return {
        ok: false,
        error: `Task "${item.title}" references missing project "${item.projectId}". Import aborted to preserve referential integrity.`,
      };
    }
    tasks.push({
      id: item.id,
      projectId: item.projectId,
      title: item.title,
      description: item.description,
      priority: item.priority,
      status: item.status,
      dueDate: item.dueDate,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }

  return { ok: true, projects, tasks };
}

export function parseAndValidateProjectBackup(
  rawJson: string,
): ProjectBackupParseResult {
  if (!rawJson.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  return validateProjectBackupObject(parsed);
}
