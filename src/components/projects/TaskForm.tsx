import { useState, type FormEvent } from 'react';
import type {
  Project,
  ProjectTask,
  TaskDraft,
  TaskPriority,
  TaskStatus,
} from '../../types/project';
import { TASK_PRIORITIES, TASK_STATUSES } from '../../utils/projectHelpers';
import { Card } from '../Card';
import styles from './ProjectManager.module.css';

interface TaskFormProps {
  projects: readonly Project[];
  defaultProjectId: string;
  initial?: ProjectTask | null;
  isSaving: boolean;
  onSave: (draft: TaskDraft) => Promise<void>;
  onCancel: () => void;
}

export function TaskForm({
  projects,
  defaultProjectId,
  initial,
  isSaving,
  onSave,
  onCancel,
}: TaskFormProps) {
  const [projectId, setProjectId] = useState(
    initial?.projectId ?? defaultProjectId,
  );
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(
    initial?.priority ?? 'Medium',
  );
  const [status, setStatus] = useState<TaskStatus>(initial?.status ?? 'Todo');
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!projectId) {
      setError('Select a project for this task.');
      return;
    }
    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }
    setError(null);
    await onSave({
      projectId,
      title,
      description,
      priority,
      status,
      dueDate: dueDate || undefined,
    });
  };

  return (
    <Card
      title={initial ? 'Edit Task' : 'New Task'}
      subtitle="Associated with selected project"
    >
      <form className={styles.formGrid} onSubmit={handleSubmit}>
        {error && (
          <div role="status" className={styles.bannerError}>
            <span>{error}</span>
          </div>
        )}

        <div className={styles.twoCol}>
          <div className={styles.field}>
            <label htmlFor="task-title" className={styles.label}>
              Task Title *
            </label>
            <input
              id="task-title"
              type="text"
              className={styles.input}
              placeholder="e.g. Implement Kanban column filtering"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="task-project" className={styles.label}>
              Project
            </label>
            <select
              id="task-project"
              className={styles.select}
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="task-desc" className={styles.label}>
            Description
          </label>
          <textarea
            id="task-desc"
            className={styles.textarea}
            placeholder="Acceptance criteria or implementation notes..."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div className={styles.twoCol}>
          <div className={styles.field}>
            <label htmlFor="task-priority" className={styles.label}>
              Priority
            </label>
            <select
              id="task-priority"
              className={styles.select}
              value={priority}
              onChange={(event) =>
                setPriority(event.target.value as TaskPriority)
              }
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="task-status" className={styles.label}>
              Status
            </label>
            <select
              id="task-status"
              className={styles.select}
              value={status}
              onChange={(event) => setStatus(event.target.value as TaskStatus)}
            >
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="task-due" className={styles.label}>
            Due Date (optional)
          </label>
          <input
            id="task-due"
            type="date"
            className={styles.input}
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </div>

        <div className={styles.actions}>
          <button
            type="submit"
            className={styles.primaryBtn}
            disabled={isSaving}
          >
            {isSaving ? 'Saving...' : initial ? 'Save Task' : 'Create Task'}
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={onCancel}
            disabled={isSaving}
          >
            Cancel
          </button>
        </div>
      </form>
    </Card>
  );
}
