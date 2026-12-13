import type {
  Project,
  ProjectDraft,
  ProjectTask,
  TaskDraft,
} from '../types/project';
import { IndexedDbStore } from './indexedDbStore.ts';

export interface ProjectBackupImportSummary {
  addedProjects: Project[];
  skippedProjects: number;
  addedTasks: ProjectTask[];
  skippedTasks: number;
}

export interface ProjectRepository {
  getAllProjects(): Promise<Project[]>;
  getAllTasks(): Promise<ProjectTask[]>;
  createProject(draft: ProjectDraft): Promise<Project>;
  updateProject(id: string, patch: Partial<ProjectDraft>): Promise<Project>;
  deleteProject(id: string): Promise<string[]>;
  createTask(draft: TaskDraft): Promise<ProjectTask>;
  updateTask(id: string, patch: Partial<TaskDraft>): Promise<ProjectTask>;
  deleteTask(id: string): Promise<void>;
  importBackup(
    projects: readonly Project[],
    tasks: readonly ProjectTask[],
  ): Promise<ProjectBackupImportSummary>;
}

function nextId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function createProjectRecord(draft: ProjectDraft): Project {
  const now = new Date().toISOString();
  return {
    id: nextId('proj'),
    title: draft.title.trim(),
    description: draft.description.trim(),
    status: draft.status,
    startDate: draft.startDate || undefined,
    targetDate: draft.targetDate || undefined,
    tags: draft.tags.map((t) => t.trim()).filter(Boolean),
    createdAt: now,
    updatedAt: now,
  };
}

function applyProjectPatch(
  existing: Project,
  patch: Partial<ProjectDraft>,
): Project {
  return {
    ...existing,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    description:
      patch.description !== undefined
        ? patch.description.trim()
        : existing.description,
    status: patch.status !== undefined ? patch.status : existing.status,
    startDate:
      patch.startDate !== undefined
        ? patch.startDate || undefined
        : existing.startDate,
    targetDate:
      patch.targetDate !== undefined
        ? patch.targetDate || undefined
        : existing.targetDate,
    tags:
      patch.tags !== undefined
        ? patch.tags.map((t) => t.trim()).filter(Boolean)
        : existing.tags,
    updatedAt: new Date().toISOString(),
  };
}

function createTaskRecord(draft: TaskDraft): ProjectTask {
  const now = new Date().toISOString();
  return {
    id: nextId('task'),
    projectId: draft.projectId,
    title: draft.title.trim(),
    description: draft.description.trim(),
    priority: draft.priority,
    status: draft.status,
    dueDate: draft.dueDate || undefined,
    createdAt: now,
    updatedAt: now,
  };
}

function applyTaskPatch(
  existing: ProjectTask,
  patch: Partial<TaskDraft>,
): ProjectTask {
  return {
    ...existing,
    projectId:
      patch.projectId !== undefined ? patch.projectId : existing.projectId,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    description:
      patch.description !== undefined
        ? patch.description.trim()
        : existing.description,
    priority: patch.priority !== undefined ? patch.priority : existing.priority,
    status: patch.status !== undefined ? patch.status : existing.status,
    dueDate:
      patch.dueDate !== undefined ? patch.dueDate || undefined : existing.dueDate,
    updatedAt: new Date().toISOString(),
  };
}

export class IndexedDbProjectRepository implements ProjectRepository {
  private readonly projectStore = new IndexedDbStore<Project>(
    'devhub-projects',
    'projects',
    1,
  );
  private readonly taskStore = new IndexedDbStore<ProjectTask>(
    'devhub-tasks',
    'tasks',
    1,
  );

  getAllProjects(): Promise<Project[]> {
    return this.projectStore.getAll();
  }

  getAllTasks(): Promise<ProjectTask[]> {
    return this.taskStore.getAll();
  }

  createProject(draft: ProjectDraft): Promise<Project> {
    return this.projectStore.add(createProjectRecord(draft));
  }

  updateProject(id: string, patch: Partial<ProjectDraft>): Promise<Project> {
    return this.projectStore.updateById(id, (existing) =>
      applyProjectPatch(existing, patch),
    );
  }

  async deleteProject(id: string): Promise<string[]> {
    const tasks = await this.taskStore.getAll();
    const childTaskIds = tasks
      .filter((t) => t.projectId === id)
      .map((t) => t.id);

    for (const taskId of childTaskIds) {
      await this.taskStore.remove(taskId);
    }
    await this.projectStore.remove(id);
    return childTaskIds;
  }

  async createTask(draft: TaskDraft): Promise<ProjectTask> {
    const projects = await this.projectStore.getAll();
    if (!projects.some((p) => p.id === draft.projectId)) {
      throw new Error('Cannot create task for a non-existent project.');
    }
    return this.taskStore.add(createTaskRecord(draft));
  }

  async updateTask(id: string, patch: Partial<TaskDraft>): Promise<ProjectTask> {
    if (patch.projectId !== undefined) {
      const projects = await this.projectStore.getAll();
      if (!projects.some((p) => p.id === patch.projectId)) {
        throw new Error('Cannot move task to a non-existent project.');
      }
    }
    return this.taskStore.updateById(id, (existing) =>
      applyTaskPatch(existing, patch),
    );
  }

  deleteTask(id: string): Promise<void> {
    return this.taskStore.remove(id);
  }

  async importBackup(
    projects: readonly Project[],
    tasks: readonly ProjectTask[],
  ): Promise<ProjectBackupImportSummary> {
    const projectResult = await this.projectStore.importMany(projects);
    const allProjects = await this.projectStore.getAll();
    const validProjectIds = new Set(allProjects.map((p) => p.id));

    const referentiallyValidTasks = tasks.filter((t) =>
      validProjectIds.has(t.projectId),
    );
    const taskResult = await this.taskStore.importMany(referentiallyValidTasks);

    return {
      addedProjects: projectResult.added,
      skippedProjects: projectResult.skippedCount,
      addedTasks: taskResult.added,
      skippedTasks:
        taskResult.skippedCount +
        (tasks.length - referentiallyValidTasks.length),
    };
  }
}

export class InMemoryProjectRepository implements ProjectRepository {
  private readonly projects = new Map<string, Project>();
  private readonly tasks = new Map<string, ProjectTask>();

  async getAllProjects(): Promise<Project[]> {
    return Array.from(this.projects.values());
  }

  async getAllTasks(): Promise<ProjectTask[]> {
    return Array.from(this.tasks.values());
  }

  async createProject(draft: ProjectDraft): Promise<Project> {
    const project = createProjectRecord(draft);
    this.projects.set(project.id, project);
    return project;
  }

  async updateProject(
    id: string,
    patch: Partial<ProjectDraft>,
  ): Promise<Project> {
    const existing = this.projects.get(id);
    if (!existing) {
      throw new Error(`Project "${id}" was not found.`);
    }
    const updated = applyProjectPatch(existing, patch);
    this.projects.set(id, updated);
    return updated;
  }

  async deleteProject(id: string): Promise<string[]> {
    const removedTaskIds: string[] = [];
    for (const [taskId, task] of this.tasks.entries()) {
      if (task.projectId === id) {
        this.tasks.delete(taskId);
        removedTaskIds.push(taskId);
      }
    }
    this.projects.delete(id);
    return removedTaskIds;
  }

  async createTask(draft: TaskDraft): Promise<ProjectTask> {
    if (!this.projects.has(draft.projectId)) {
      throw new Error('Cannot create task for a non-existent project.');
    }
    const task = createTaskRecord(draft);
    this.tasks.set(task.id, task);
    return task;
  }

  async updateTask(id: string, patch: Partial<TaskDraft>): Promise<ProjectTask> {
    const existing = this.tasks.get(id);
    if (!existing) {
      throw new Error(`Task "${id}" was not found.`);
    }
    if (patch.projectId !== undefined && !this.projects.has(patch.projectId)) {
      throw new Error('Cannot move task to a non-existent project.');
    }
    const updated = applyTaskPatch(existing, patch);
    this.tasks.set(id, updated);
    return updated;
  }

  async deleteTask(id: string): Promise<void> {
    this.tasks.delete(id);
  }

  async importBackup(
    projects: readonly Project[],
    tasks: readonly ProjectTask[],
  ): Promise<ProjectBackupImportSummary> {
    const addedProjects: Project[] = [];
    let skippedProjects = 0;

    for (const p of projects) {
      if (this.projects.has(p.id)) {
        skippedProjects += 1;
        continue;
      }
      this.projects.set(p.id, p);
      addedProjects.push(p);
    }

    const addedTasks: ProjectTask[] = [];
    let skippedTasks = 0;

    for (const t of tasks) {
      if (this.tasks.has(t.id) || !this.projects.has(t.projectId)) {
        skippedTasks += 1;
        continue;
      }
      this.tasks.set(t.id, t);
      addedTasks.push(t);
    }

    return {
      addedProjects,
      skippedProjects,
      addedTasks,
      skippedTasks,
    };
  }
}

export const projectRepository: ProjectRepository =
  new IndexedDbProjectRepository();
