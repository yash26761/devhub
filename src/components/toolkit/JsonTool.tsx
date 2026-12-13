import { useState } from 'react';
import { formatJson, minifyJson, validateJson } from '../../utils/toolkit';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import styles from './Toolkit.module.css';

interface FeedbackState {
  type: 'success' | 'error';
  text: string;
}

export function JsonTool() {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const handleFormat = () => {
    const result = formatJson(input);
    if (result.ok) {
      setOutput(result.output);
      setFeedback({ type: 'success', text: result.message });
    } else {
      setFeedback({ type: 'error', text: result.error });
    }
  };

  const handleMinify = () => {
    const result = minifyJson(input);
    if (result.ok) {
      setOutput(result.output);
      setFeedback({ type: 'success', text: result.message });
    } else {
      setFeedback({ type: 'error', text: result.error });
    }
  };

  const handleValidate = () => {
    const result = validateJson(input);
    if (result.ok) {
      setFeedback({ type: 'success', text: result.message });
    } else {
      setFeedback({ type: 'error', text: result.error });
    }
  };

  const handleClear = () => {
    setInput('');
    setOutput('');
    setFeedback(null);
  };

  return (
    <Card
      title="JSON Formatter & Validator"
      subtitle="Format, minify, and validate JSON locally"
    >
      <div className={styles.toolbar}>
        <div className={styles.btnGroup}>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={handleFormat}
          >
            Format
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={handleMinify}
          >
            Minify
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={handleValidate}
          >
            Validate
          </button>
        </div>

        <div className={styles.btnGroup}>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={handleClear}
          >
            Clear
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={
            feedback.type === 'success'
              ? styles.feedbackSuccess
              : styles.feedbackError
          }
        >
          {feedback.text}
        </div>
      )}

      <div className={styles.splitGrid}>
        <div className={styles.fieldGroup}>
          <div className={styles.labelRow}>
            <label htmlFor="json-input" className={styles.label}>
              Input JSON
            </label>
          </div>
          <textarea
            id="json-input"
            className={styles.textarea}
            placeholder='{"name": "DEVHUB", "phase": 2}'
            value={input}
            onChange={(event) => setInput(event.target.value)}
            spellCheck={false}
          />
        </div>

        <div className={styles.fieldGroup}>
          <div className={styles.labelRow}>
            <label htmlFor="json-output" className={styles.label}>
              Output
            </label>
            <CopyButton value={output} label="Copy output" />
          </div>
          <textarea
            id="json-output"
            className={styles.textarea}
            value={output}
            readOnly
            placeholder="Formatted or minified JSON will appear here."
            spellCheck={false}
          />
        </div>
      </div>
    </Card>
  );
}
