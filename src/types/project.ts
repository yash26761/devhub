export type ProjectStatus = 'Planning' | 'Active' | 'On Hold' | 'Completed';

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type TaskStatus = 'Todo' | 'In Progress' | 'Review' | 'Done';

export interface Project {
  id: string;
  title: string;
  description: string;
  status: ProjectStatus;
  startDate?: string;
  targetDate?: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDraft {
  title: string;
  description: string;
  status: ProjectStatus;
  startDate?: string;
  targetDate?: string;
  tags: string[];
}

export interface ProjectTask {
  id: string;
  projectId: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDraft {
  projectId: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string;
}

export interface ProjectBackupPayload {
  version: 1;
  exportedAt: string;
  projects: Project[];
  tasks: ProjectTask[];
}
