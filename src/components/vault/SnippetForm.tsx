import { useState, type FormEvent } from 'react';
import type { CodeSnippet, SnippetDraft } from '../../types/snippet';
import {
  COMMON_CATEGORIES,
  COMMON_LANGUAGES,
  parseTagsInput,
} from '../../utils/snippetHelpers';
import { Card } from '../Card';
import styles from './CodeVault.module.css';

interface SnippetFormProps {
  initial?: CodeSnippet | null;
  isSaving: boolean;
  onSave: (draft: SnippetDraft) => Promise<void>;
  onCancel: () => void;
}

export function SnippetForm({
  initial,
  isSaving,
  onSave,
  onCancel,
}: SnippetFormProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [language, setLanguage] = useState(initial?.language ?? 'TypeScript');
  const [category, setCategory] = useState(initial?.category ?? 'Utilities');
  const [tagsText, setTagsText] = useState(initial?.tags.join(', ') ?? '');
  const [code, setCode] = useState(initial?.code ?? '');
  const [isFavorite, setIsFavorite] = useState(initial?.isFavorite ?? false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setValidationError('Snippet title is required.');
      return;
    }
    if (!code.trim()) {
      setValidationError('Code content is required.');
      return;
    }
    setValidationError(null);
    await onSave({
      title,
      description,
      language,
      category,
      tags: parseTagsInput(tagsText),
      code,
      isFavorite,
    });
  };

  return (
    <Card
      title={initial ? 'Edit Snippet' : 'New Snippet'}
      subtitle="Stored locally in IndexedDB"
    >
      <form className={styles.formGrid} onSubmit={handleSubmit}>
        {validationError && (
          <div role="status" className={styles.bannerError}>
            <span>{validationError}</span>
          </div>
        )}

        <div className={styles.field}>
          <label htmlFor="snippet-title" className={styles.label}>
            Title *
          </label>
          <input
            id="snippet-title"
            type="text"
            className={styles.input}
            placeholder="e.g. Debounced React Hook"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="snippet-desc" className={styles.label}>
            Description
          </label>
          <input
            id="snippet-desc"
            type="text"
            className={styles.input}
            placeholder="Short note on when and how to use this snippet"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div className={styles.twoCol}>
          <div className={styles.field}>
            <label htmlFor="snippet-lang" className={styles.label}>
              Language
            </label>
            <select
              id="snippet-lang"
              className={styles.select}
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              {COMMON_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="snippet-cat" className={styles.label}>
              Category
            </label>
            <select
              id="snippet-cat"
              className={styles.select}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {COMMON_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="snippet-tags" className={styles.label}>
            Tags (comma-separated)
          </label>
          <input
            id="snippet-tags"
            type="text"
            className={styles.input}
            placeholder="e.g. react, async, utils"
            value={tagsText}
            onChange={(event) => setTagsText(event.target.value)}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="snippet-code" className={styles.label}>
            Code *
          </label>
          <textarea
            id="snippet-code"
            className={styles.textarea}
            placeholder="Paste or write your code snippet here..."
            value={code}
            onChange={(event) => setCode(event.target.value)}
            spellCheck={false}
          />
        </div>

        <label className={styles.checkboxRow}>
          <input
            type="checkbox"
            checked={isFavorite}
            onChange={(event) => setIsFavorite(event.target.checked)}
          />
          <span>Mark as favorite</span>
        </label>

        <div className={styles.detailActions}>
          <button
            type="submit"
            className={styles.primaryBtn}
            disabled={isSaving}
          >
            {isSaving ? 'Saving...' : initial ? 'Save Changes' : 'Create Snippet'}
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
