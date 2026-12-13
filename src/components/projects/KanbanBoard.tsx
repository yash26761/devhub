import type { ProjectTask, TaskStatus } from '../../types/project';
import { isTaskOverdue, TASK_STATUSES } from '../../utils/projectHelpers';
import styles from './ProjectManager.module.css';

interface KanbanBoardProps {
  tasks: readonly ProjectTask[];
  projectNameById?: ReadonlyMap<string, string>;
  onChangeStatus: (taskId: string, status: TaskStatus) => void;
  onEditTask: (task: ProjectTask) => void;
  onDeleteTask: (taskId: string) => void;
}

export function KanbanBoard({
  tasks,
  projectNameById,
  onChangeStatus,
  onEditTask,
  onDeleteTask,
}: KanbanBoardProps) {
  return (
    <div className={styles.kanbanGrid}>
      {TASK_STATUSES.map((columnStatus) => {
        const columnTasks = tasks.filter((t) => t.status === columnStatus);
        return (
          <section
            key={columnStatus}
            className={styles.kanbanCol}
            aria-label={`${columnStatus} column`}
          >
            <header className={styles.kanbanHeader}>
              <span>{columnStatus}</span>
              <span className={styles.badge}>{columnTasks.length}</span>
            </header>

            {columnTasks.length === 0 ? (
              <p className={styles.subheading}>No tasks</p>
            ) : (
              columnTasks.map((task) => {
                const overdue = isTaskOverdue(task);
                const projectName = projectNameById?.get(task.projectId);
                return (
                  <article key={task.id} className={styles.kanbanCard}>
                    <div className={styles.taskTitle}>{task.title}</div>
                    {task.description && (
                      <p className={styles.taskDesc}>{task.description}</p>
                    )}

                    <div className={styles.badgeRow}>
                      <span className={styles.badge}>{task.priority}</span>
                      {projectName && (
                        <span className={styles.badge}>{projectName}</span>
                      )}
                      {task.dueDate && (
                        <span
                          className={`${styles.badge} ${overdue ? styles.badgeOverdue : ''}`}
                        >
                          {overdue ? `Overdue · ${task.dueDate}` : task.dueDate}
                        </span>
                      )}
                    </div>

                    <select
                      aria-label={`Move ${task.title} status`}
                      className={styles.select}
                      value={task.status}
                      onChange={(event) =>
                        onChangeStatus(
                          task.id,
                          event.target.value as TaskStatus,
                        )
                      }
                    >
                      {TASK_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => onEditTask(task)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() => onDeleteTask(task.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        );
      })}
    </div>
  );
}
