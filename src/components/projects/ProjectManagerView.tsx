import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { projectRepository } from '../../repositories/projectRepository';
import type {
  Project,
  ProjectDraft,
  ProjectTask,
  TaskDraft,
  TaskStatus,
} from '../../types/project';
import {
  calculateProjectProgress,
  filterProjects,
  filterTasks,
  isTaskOverdue,
  parseAndValidateProjectBackup,
  PROJECT_STATUSES,
  serializeProjectBackup,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from '../../utils/projectHelpers';
import { Card } from '../Card';
import { EmptyState } from '../EmptyState';
import { NavIcon } from '../Icons';
import { KanbanBoard } from './KanbanBoard';
import { ProjectForm } from './ProjectForm';
import styles from './ProjectManager.module.css';
import { TaskForm } from './TaskForm';

type MainTab = 'overview' | 'details' | 'tasks';
type TaskDisplayMode = 'list' | 'kanban';
type FormOverlay =
  | { kind: 'none' }
  | { kind: 'create-project' }
  | { kind: 'edit-project'; project: Project }
  | { kind: 'create-task'; defaultProjectId: string }
  | { kind: 'edit-task'; task: ProjectTask };

interface BannerState {
  type: 'success' | 'error';
  text: string;
}

export function ProjectManagerView() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [mainTab, setMainTab] = useState<MainTab>('overview');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null,
  );
  const [taskDisplayMode, setTaskDisplayMode] =
    useState<TaskDisplayMode>('list');
  const [formState, setFormState] = useState<FormOverlay>({ kind: 'none' });
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<
    string | null
  >(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(
    null,
  );
  const [banner, setBanner] = useState<BannerState | null>(null);

  const [projectQuery, setProjectQuery] = useState('');
  const [projectStatusFilter, setProjectStatusFilter] = useState('all');

  const [taskQuery, setTaskQuery] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState('all');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState('all');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [loadedProjects, loadedTasks] = await Promise.all([
          projectRepository.getAllProjects(),
          projectRepository.getAllTasks(),
        ]);
        if (!cancelled) {
          setProjects(loadedProjects);
          setTasks(loadedTasks);
          if (loadedProjects.length > 0) {
            const sorted = [...loadedProjects].sort((a, b) =>
              b.updatedAt.localeCompare(a.updatedAt),
            );
            setSelectedProjectId(sorted[0]?.id ?? null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setBanner({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : 'Failed to load projects and tasks from IndexedDB.',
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
  }, []);

  const projectNameById = useMemo(
    () => new Map(projects.map((p) => [p.id, p.title])),
    [projects],
  );

  const filteredProjects = useMemo(
    () => filterProjects(projects, projectQuery, projectStatusFilter),
    [projects, projectQuery, projectStatusFilter],
  );

  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) ?? null;

  const projectTasks = useMemo(
    () =>
      selectedProject
        ? tasks.filter((t) => t.projectId === selectedProject.id)
        : [],
    [tasks, selectedProject],
  );

  const filteredDetailTasks = useMemo(
    () =>
      filterTasks(tasks, {
        query: taskQuery,
        status: taskStatusFilter,
        priority: taskPriorityFilter,
        projectId:
          mainTab === 'details' && selectedProject
            ? selectedProject.id
            : undefined,
      }),
    [
      tasks,
      taskQuery,
      taskStatusFilter,
      taskPriorityFilter,
      mainTab,
      selectedProject,
    ],
  );

  const handleSaveProject = async (draft: ProjectDraft) => {
    setIsSaving(true);
    setBanner(null);
    try {
      if (formState.kind === 'edit-project') {
        const updated = await projectRepository.updateProject(
          formState.project.id,
          draft,
        );
        setProjects((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p)),
        );
        setSelectedProjectId(updated.id);
        setFormState({ kind: 'none' });
        setBanner({ type: 'success', text: 'Project updated.' });
      } else {
        const created = await projectRepository.createProject(draft);
        setProjects((prev) => [created, ...prev]);
        setSelectedProjectId(created.id);
        setMainTab('details');
        setFormState({ kind: 'none' });
        setBanner({ type: 'success', text: 'Project created.' });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save project.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      const removedTaskIds = await projectRepository.deleteProject(projectId);
      const removedSet = new Set(removedTaskIds);
      const remainingProjects = projects.filter((p) => p.id !== projectId);
      setProjects(remainingProjects);
      setTasks((prev) => prev.filter((t) => !removedSet.has(t.id)));
      setConfirmDeleteProjectId(null);
      if (selectedProjectId === projectId) {
        setSelectedProjectId(remainingProjects[0]?.id ?? null);
        setMainTab('overview');
      }
      setBanner({
        type: 'success',
        text: `Project deleted${removedTaskIds.length > 0 ? ` along with ${removedTaskIds.length} associated task(s)` : ''}.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete project.',
      });
    }
  };

  const handleSaveTask = async (draft: TaskDraft) => {
    setIsSaving(true);
    setBanner(null);
    try {
      if (formState.kind === 'edit-task') {
        const updated = await projectRepository.updateTask(
          formState.task.id,
          draft,
        );
        setTasks((prev) =>
          prev.map((t) => (t.id === updated.id ? updated : t)),
        );
        setFormState({ kind: 'none' });
        setBanner({ type: 'success', text: 'Task updated.' });
      } else {
        const created = await projectRepository.createTask(draft);
        setTasks((prev) => [created, ...prev]);
        setFormState({ kind: 'none' });
        setBanner({ type: 'success', text: 'Task created.' });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save task.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTaskStatusChange = async (
    taskId: string,
    status: TaskStatus,
  ) => {
    try {
      const updated = await projectRepository.updateTask(taskId, { status });
      setTasks((prev) =>
        prev.map((t) => (t.id === updated.id ? updated : t)),
      );
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to update task status.',
      });
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await projectRepository.deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      setConfirmDeleteTaskId(null);
      setBanner({ type: 'success', text: 'Task deleted.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete task.',
      });
    }
  };

  const handleExport = () => {
    if (projects.length === 0) {
      setBanner({
        type: 'error',
        text: 'No projects available to export.',
      });
      return;
    }
    const json = serializeProjectBackup(projects, tasks);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `devhub-projects-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setBanner({
      type: 'success',
      text: `Exported ${projects.length} project(s) and ${tasks.length} task(s).`,
    });
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const rawText = await file.text();
      const parsed = parseAndValidateProjectBackup(rawText);
      if (!parsed.ok) {
        setBanner({ type: 'error', text: parsed.error });
        return;
      }

      const summary = await projectRepository.importBackup(
        parsed.projects,
        parsed.tasks,
      );
      if (summary.addedProjects.length > 0) {
        setProjects((prev) => [...summary.addedProjects, ...prev]);
        setSelectedProjectId((prevId) => prevId ?? summary.addedProjects[0]?.id ?? null);
      }
      if (summary.addedTasks.length > 0) {
        setTasks((prev) => [...summary.addedTasks, ...prev]);
      }

      setBanner({
        type: 'success',
        text: `Imported ${summary.addedProjects.length} project(s) and ${summary.addedTasks.length} task(s); skipped ${summary.skippedProjects} project(s) and ${summary.skippedTasks} task(s).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to import backup file.',
      });
    }
  };

  const renderTaskSection = (showProjectBadge: boolean) => (
    <>
      <div className={styles.headerRow}>
        <div className={styles.tabBar} role="group" aria-label="Task display mode">
          <button
            type="button"
            className={`${styles.tabBtn} ${taskDisplayMode === 'list' ? styles.tabBtnActive : ''}`}
            onClick={() => setTaskDisplayMode('list')}
          >
            Task List
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${taskDisplayMode === 'kanban' ? styles.tabBtnActive : ''}`}
            onClick={() => setTaskDisplayMode('kanban')}
          >
            Kanban Board
          </button>
        </div>

        <button
          type="button"
          className={styles.primaryBtn}
          disabled={projects.length === 0}
          onClick={() =>
            setFormState({
              kind: 'create-task',
              defaultProjectId:
                selectedProject?.id ?? projects[0]?.id ?? '',
            })
          }
        >
          New Task
        </button>
      </div>

      <div className={styles.filterBar} role="search" aria-label="Task filters">
        <input
          type="search"
          className={styles.input}
          placeholder="Search tasks by title or description..."
          aria-label="Search tasks"
          value={taskQuery}
          onChange={(event) => setTaskQuery(event.target.value)}
        />
        <select
          className={styles.select}
          aria-label="Filter tasks by status"
          value={taskStatusFilter}
          onChange={(event) => setTaskStatusFilter(event.target.value)}
        >
          <option value="all">All statuses</option>
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          className={styles.select}
          aria-label="Filter tasks by priority"
          value={taskPriorityFilter}
          onChange={(event) => setTaskPriorityFilter(event.target.value)}
        >
          <option value="all">All priorities</option>
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {confirmDeleteTaskId && (
        <div className={styles.confirmBox} role="alert">
          <span>Delete this task permanently?</span>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.dangerBtn}
              onClick={() => void handleDeleteTask(confirmDeleteTaskId)}
            >
              Confirm Delete
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setConfirmDeleteTaskId(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {filteredDetailTasks.length === 0 ? (
        <Card>
          <EmptyState
            icon={<NavIcon id="projects" size={18} />}
            title="No tasks found"
            description="Create a task or adjust your status/priority filters."
          />
        </Card>
      ) : taskDisplayMode === 'kanban' ? (
        <KanbanBoard
          tasks={filteredDetailTasks}
          projectNameById={showProjectBadge ? projectNameById : undefined}
          onChangeStatus={(id, status) => void handleTaskStatusChange(id, status)}
          onEditTask={(task) => setFormState({ kind: 'edit-task', task })}
          onDeleteTask={(id) => setConfirmDeleteTaskId(id)}
        />
      ) : (
        <div className={styles.taskList}>
          {filteredDetailTasks.map((task) => {
            const overdue = isTaskOverdue(task);
            return (
              <div key={task.id} className={styles.taskRow}>
                <div className={styles.taskMain}>
                  <span className={styles.taskTitle}>{task.title}</span>
                  {task.description && (
                    <span className={styles.taskDesc}>{task.description}</span>
                  )}
                  <div className={styles.badgeRow}>
                    {showProjectBadge && (
                      <span className={styles.badge}>
                        {projectNameById.get(task.projectId) ?? 'Project'}
                      </span>
                    )}
                    <span className={styles.badge}>{task.priority}</span>
                    {task.dueDate && (
                      <span
                        className={`${styles.badge} ${overdue ? styles.badgeOverdue : ''}`}
                      >
                        {overdue ? `Overdue · ${task.dueDate}` : `Due ${task.dueDate}`}
                      </span>
                    )}
                  </div>
                </div>

                <div className={styles.taskControls}>
                  <select
                    aria-label={`Status for ${task.title}`}
                    className={styles.select}
                    style={{ width: '136px' }}
                    value={task.status}
                    onChange={(event) =>
                      void handleTaskStatusChange(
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
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => setFormState({ kind: 'edit-task', task })}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className={styles.dangerBtn}
                    onClick={() => setConfirmDeleteTaskId(task.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  return (
    <div className={styles.manager}>
      <header className={styles.headerRow}>
        <div>
          <h2 className={styles.heading}>Project Manager</h2>
          <p className={styles.subheading}>
            Organize projects, milestones, and Kanban tasks locally in
            IndexedDB.
          </p>
        </div>

        <div className={styles.actions}>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={handleImportFile}
          />
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => fileInputRef.current?.click()}
          >
            Import JSON
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={handleExport}
            disabled={projects.length === 0}
          >
            Export JSON
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => setFormState({ kind: 'create-project' })}
          >
            New Project
          </button>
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

      <div className={styles.tabBar} role="tablist" aria-label="Project views">
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'overview'}
          className={`${styles.tabBtn} ${mainTab === 'overview' ? styles.tabBtnActive : ''}`}
          onClick={() => {
            setMainTab('overview');
            setFormState({ kind: 'none' });
          }}
        >
          Overview ({projects.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'details'}
          className={`${styles.tabBtn} ${mainTab === 'details' ? styles.tabBtnActive : ''}`}
          onClick={() => {
            setMainTab('details');
            setFormState({ kind: 'none' });
          }}
        >
          Project Details
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'tasks'}
          className={`${styles.tabBtn} ${mainTab === 'tasks' ? styles.tabBtnActive : ''}`}
          onClick={() => {
            setMainTab('tasks');
            setFormState({ kind: 'none' });
          }}
        >
          All Tasks ({tasks.length})
        </button>
      </div>

      {formState.kind === 'create-project' && (
        <ProjectForm
          isSaving={isSaving}
          onSave={handleSaveProject}
          onCancel={() => setFormState({ kind: 'none' })}
        />
      )}

      {formState.kind === 'edit-project' && (
        <ProjectForm
          initial={formState.project}
          isSaving={isSaving}
          onSave={handleSaveProject}
          onCancel={() => setFormState({ kind: 'none' })}
        />
      )}

      {(formState.kind === 'create-task' || formState.kind === 'edit-task') && (
        <TaskForm
          projects={projects}
          defaultProjectId={
            formState.kind === 'create-task'
              ? formState.defaultProjectId
              : formState.task.projectId
          }
          initial={formState.kind === 'edit-task' ? formState.task : null}
          isSaving={isSaving}
          onSave={handleSaveTask}
          onCancel={() => setFormState({ kind: 'none' })}
        />
      )}

      {isLoading ? (
        <Card>
          <p className={styles.subheading}>Loading Project Manager...</p>
        </Card>
      ) : mainTab === 'overview' ? (
        <>
          <div className={styles.filterBar} role="search" aria-label="Project filters">
            <input
              type="search"
              className={styles.input}
              placeholder="Search projects or tech stack..."
              aria-label="Search projects"
              value={projectQuery}
              onChange={(event) => setProjectQuery(event.target.value)}
            />
            <select
              className={styles.select}
              aria-label="Filter projects by status"
              value={projectStatusFilter}
              onChange={(event) => setProjectStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <div />
          </div>

          {filteredProjects.length === 0 ? (
            <Card>
              <EmptyState
                icon={<NavIcon id="projects" size={18} />}
                title={
                  projects.length === 0
                    ? 'No projects yet'
                    : 'No matching projects'
                }
                description={
                  projects.length === 0
                    ? 'Create your first project or import a JSON backup to start tracking tasks.'
                    : 'Try clearing your search query or changing the status filter.'
                }
                action={
                  projects.length === 0 ? (
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={() => setFormState({ kind: 'create-project' })}
                    >
                      New Project
                    </button>
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <div className={styles.projectGrid}>
              {filteredProjects.map((project) => {
                const pTasks = tasks.filter((t) => t.projectId === project.id);
                const progress = calculateProjectProgress(pTasks);
                const overdueCount = pTasks.filter((t) =>
                  isTaskOverdue(t),
                ).length;

                return (
                  <button
                    key={project.id}
                    type="button"
                    className={styles.projectCardBtn}
                    onClick={() => {
                      setSelectedProjectId(project.id);
                      setMainTab('details');
                    }}
                  >
                    <div className={styles.projectTop}>
                      <span className={styles.projectTitle}>
                        {project.title}
                      </span>
                      <span className={`${styles.badge} ${styles.badgeAccent}`}>
                        {project.status}
                      </span>
                    </div>

                    {project.description && (
                      <p className={styles.projectDesc}>
                        {project.description}
                      </p>
                    )}

                    <div className={styles.badgeRow}>
                      {project.tags.map((tag) => (
                        <span key={tag} className={styles.badge}>
                          {tag}
                        </span>
                      ))}
                      {overdueCount > 0 && (
                        <span
                          className={`${styles.badge} ${styles.badgeOverdue}`}
                        >
                          {overdueCount} overdue
                        </span>
                      )}
                    </div>

                    <div className={styles.progressWrap}>
                      <div className={styles.progressMeta}>
                        <span>
                          {progress.completed} / {progress.total} tasks
                        </span>
                        <span>{progress.percentage}%</span>
                      </div>
                      <div className={styles.progressTrack}>
                        <div
                          className={styles.progressFill}
                          style={{ width: `${progress.percentage}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      ) : mainTab === 'details' ? (
        selectedProject ? (
          <>
            <Card>
              <div className={styles.headerRow}>
                <div>
                  <h3 className={styles.heading}>{selectedProject.title}</h3>
                  {selectedProject.description && (
                    <p className={styles.subheading}>
                      {selectedProject.description}
                    </p>
                  )}
                </div>
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() =>
                      setFormState({
                        kind: 'edit-project',
                        project: selectedProject,
                      })
                    }
                  >
                    Edit Project
                  </button>
                  <button
                    type="button"
                    className={styles.dangerBtn}
                    onClick={() =>
                      setConfirmDeleteProjectId(selectedProject.id)
                    }
                  >
                    Delete Project
                  </button>
                </div>
              </div>

              {confirmDeleteProjectId === selectedProject.id && (
                <div className={styles.confirmBox} role="alert">
                  <span>
                    Delete &ldquo;{selectedProject.title}&rdquo; and its{' '}
                    {projectTasks.length} task(s)? This cannot be undone.
                  </span>
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      onClick={() =>
                        void handleDeleteProject(selectedProject.id)
                      }
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => setConfirmDeleteProjectId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className={styles.badgeRow}>
                <span className={`${styles.badge} ${styles.badgeAccent}`}>
                  {selectedProject.status}
                </span>
                {selectedProject.startDate && (
                  <span className={styles.badge}>
                    Start: {selectedProject.startDate}
                  </span>
                )}
                {selectedProject.targetDate && (
                  <span className={styles.badge}>
                    Target: {selectedProject.targetDate}
                  </span>
                )}
                {selectedProject.tags.map((tag) => (
                  <span key={tag} className={styles.badge}>
                    {tag}
                  </span>
                ))}
              </div>

              {(() => {
                const progress = calculateProjectProgress(projectTasks);
                return (
                  <div className={styles.progressWrap}>
                    <div className={styles.progressMeta}>
                      <span>
                        Progress: {progress.completed} of {progress.total}{' '}
                        completed
                      </span>
                      <span>{progress.percentage}%</span>
                    </div>
                    <div className={styles.progressTrack}>
                      <div
                        className={styles.progressFill}
                        style={{ width: `${progress.percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })()}
            </Card>

            {renderTaskSection(false)}
          </>
        ) : (
          <Card>
            <EmptyState
              icon={<NavIcon id="projects" size={18} />}
              title="No project selected"
              description="Select a project from Overview or create a new project to manage its tasks."
              action={
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => setFormState({ kind: 'create-project' })}
                >
                  New Project
                </button>
              }
            />
          </Card>
        )
      ) : (
        renderTaskSection(true)
      )}
    </div>
  );
}
