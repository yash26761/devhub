import { useState } from 'react';
import { decodeUrl, encodeUrl } from '../../utils/toolkit';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import styles from './Toolkit.module.css';

interface FeedbackState {
  type: 'success' | 'error';
  text: string;
}

export function UrlTool() {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const handleEncode = () => {
    const result = encodeUrl(input);
    if (result.ok) {
      setOutput(result.output);
      setFeedback({ type: 'success', text: result.message });
    } else {
      setFeedback({ type: 'error', text: result.error });
    }
  };

  const handleDecode = () => {
    const result = decodeUrl(input);
    if (result.ok) {
      setOutput(result.output);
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
      title="URL Encoder / Decoder"
      subtitle="Percent-encode and decode URI components"
    >
      <div className={styles.toolbar}>
        <div className={styles.btnGroup}>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={handleEncode}
          >
            Encode Component
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={handleDecode}
          >
            Decode Component
          </button>
        </div>

        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={handleClear}
        >
          Clear
        </button>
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
          <label htmlFor="url-input" className={styles.label}>
            Input
          </label>
          <textarea
            id="url-input"
            className={styles.textarea}
            placeholder="Enter URL or query component..."
            value={input}
            onChange={(event) => setInput(event.target.value)}
            spellCheck={false}
          />
        </div>

        <div className={styles.fieldGroup}>
          <div className={styles.labelRow}>
            <label htmlFor="url-output" className={styles.label}>
              Output
            </label>
            <CopyButton value={output} label="Copy output" />
          </div>
          <textarea
            id="url-output"
            className={styles.textarea}
            value={output}
            readOnly
            placeholder="Encoded or decoded URL component will appear here."
            spellCheck={false}
          />
        </div>
      </div>
    </Card>
  );
}
