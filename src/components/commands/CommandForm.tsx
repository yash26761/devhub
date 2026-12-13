import { useState, type FormEvent } from 'react';
import { COMMAND_CATEGORIES } from '../../data/builtinCommands';
import type {
  CommandCategory,
  CommandDraft,
  CustomCommand,
} from '../../types/command';
import { parseTagsInput } from '../../utils/snippetHelpers';
import { Card } from '../Card';
import styles from './CommandCenter.module.css';

interface CommandFormProps {
  initial?: CustomCommand | null;
  isSaving: boolean;
  onSave: (draft: CommandDraft) => Promise<void>;
  onCancel: () => void;
}

export function CommandForm({
  initial,
  isSaving,
  onSave,
  onCancel,
}: CommandFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [command, setCommand] = useState(initial?.command ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [category, setCategory] = useState<CommandCategory>(
    initial?.category ?? 'Git',
  );
  const [tagsText, setTagsText] = useState(initial?.tags.join(', ') ?? '');
  const [example, setExample] = useState(initial?.example ?? '');
  const [argumentsNote, setArgumentsNote] = useState(
    initial?.argumentsNote ?? '',
  );
  const [isFavorite, setIsFavorite] = useState(initial?.isFavorite ?? false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setValidationError('Command name is required.');
      return;
    }
    if (!command.trim()) {
      setValidationError('Command syntax is required.');
      return;
    }
    setValidationError(null);
    await onSave({
      name,
      command,
      description,
      category,
      tags: parseTagsInput(tagsText),
      example,
      argumentsNote,
      isFavorite,
    });
  };

  return (
    <Card
      title={initial ? 'Edit Custom Command' : 'New Custom Command'}
      subtitle="Stored locally in IndexedDB (reference only)"
    >
      <form className={styles.formGrid} onSubmit={handleSubmit}>
        {validationError && (
          <div role="status" className={styles.bannerError}>
            <span>{validationError}</span>
          </div>
        )}

        <div className={styles.twoCol}>
          <div className={styles.field}>
            <label htmlFor="cmd-name" className={styles.label}>
              Name *
            </label>
            <input
              id="cmd-name"
              type="text"
              className={styles.input}
              placeholder="e.g. Tail API Logs"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="cmd-category" className={styles.label}>
              Category
            </label>
            <select
              id="cmd-category"
              className={styles.select}
              value={category}
              onChange={(event) =>
                setCategory(event.target.value as CommandCategory)
              }
            >
              {COMMAND_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="cmd-syntax" className={styles.label}>
            Command Syntax *
          </label>
          <input
            id="cmd-syntax"
            type="text"
            className={`${styles.input} ${styles.monoInput}`}
            placeholder="e.g. docker logs -f --tail 100 <container>"
            value={command}
            onChange={(event) => setCommand(event.target.value)}
            spellCheck={false}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="cmd-desc" className={styles.label}>
            Description
          </label>
          <textarea
            id="cmd-desc"
            className={styles.textarea}
            placeholder="Explain what this command does..."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="cmd-example" className={styles.label}>
            Example (optional)
          </label>
          <input
            id="cmd-example"
            type="text"
            className={`${styles.input} ${styles.monoInput}`}
            placeholder="e.g. docker logs -f --tail 100 devhub-api"
            value={example}
            onChange={(event) => setExample(event.target.value)}
            spellCheck={false}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="cmd-args" className={styles.label}>
            Arguments Explanation (optional)
          </label>
          <textarea
            id="cmd-args"
            className={styles.textarea}
            placeholder="-f: follow output; --tail 100: show last 100 lines"
            value={argumentsNote}
            onChange={(event) => setArgumentsNote(event.target.value)}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="cmd-tags" className={styles.label}>
            Tags (comma-separated)
          </label>
          <input
            id="cmd-tags"
            type="text"
            className={styles.input}
            placeholder="e.g. docker, logs, debug"
            value={tagsText}
            onChange={(event) => setTagsText(event.target.value)}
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
            {isSaving ? 'Saving...' : initial ? 'Save Changes' : 'Add Command'}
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
