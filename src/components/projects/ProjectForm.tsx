import { useState, type FormEvent } from 'react';
import type { Project, ProjectDraft, ProjectStatus } from '../../types/project';
import { PROJECT_STATUSES } from '../../utils/projectHelpers';
import { parseTagsInput } from '../../utils/snippetHelpers';
import { Card } from '../Card';
import styles from './ProjectManager.module.css';

interface ProjectFormProps {
  initial?: Project | null;
  isSaving: boolean;
  onSave: (draft: ProjectDraft) => Promise<void>;
  onCancel: () => void;
}

export function ProjectForm({
  initial,
  isSaving,
  onSave,
  onCancel,
}: ProjectFormProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [status, setStatus] = useState<ProjectStatus>(
    initial?.status ?? 'Planning',
  );
  const [startDate, setStartDate] = useState(initial?.startDate ?? '');
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? '');
  const [tagsText, setTagsText] = useState(initial?.tags.join(', ') ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('Project title is required.');
      return;
    }
    if (startDate && targetDate && targetDate < startDate) {
      setError('Target date cannot be earlier than start date.');
      return;
    }
    setError(null);
    await onSave({
      title,
      description,
      status,
      startDate: startDate || undefined,
      targetDate: targetDate || undefined,
      tags: parseTagsInput(tagsText),
    });
  };

  return (
    <Card
      title={initial ? 'Edit Project' : 'New Project'}
      subtitle="Stored locally in IndexedDB"
    >
      <form className={styles.formGrid} onSubmit={handleSubmit}>
        {error && (
          <div role="status" className={styles.bannerError}>
            <span>{error}</span>
          </div>
        )}

        <div className={styles.twoCol}>
          <div className={styles.field}>
            <label htmlFor="proj-title" className={styles.label}>
              Project Title *
            </label>
            <input
              id="proj-title"
              type="text"
              className={styles.input}
              placeholder="e.g. DEVHUB Web Client"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="proj-status" className={styles.label}>
              Status
            </label>
            <select
              id="proj-status"
              className={styles.select}
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as ProjectStatus)
              }
            >
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="proj-desc" className={styles.label}>
            Description
          </label>
          <textarea
            id="proj-desc"
            className={styles.textarea}
            placeholder="Scope, goals, and key deliverables..."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div className={styles.twoCol}>
          <div className={styles.field}>
            <label htmlFor="proj-start" className={styles.label}>
              Start Date
            </label>
            <input
              id="proj-start"
              type="date"
              className={styles.input}
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="proj-target" className={styles.label}>
              Target Date
            </label>
            <input
              id="proj-target"
              type="date"
              className={styles.input}
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
            />
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="proj-tags" className={styles.label}>
            Tech Stack / Tags (comma-separated)
          </label>
          <input
            id="proj-tags"
            type="text"
            className={styles.input}
            placeholder="e.g. React, TypeScript, IndexedDB"
            value={tagsText}
            onChange={(event) => setTagsText(event.target.value)}
          />
        </div>

        <div className={styles.actions}>
          <button
            type="submit"
            className={styles.primaryBtn}
            disabled={isSaving}
          >
            {isSaving
              ? 'Saving...'
              : initial
                ? 'Save Project'
                : 'Create Project'}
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
