import { useState } from 'react';
import { decodeBase64, encodeBase64 } from '../../utils/toolkit';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import styles from './Toolkit.module.css';

interface FeedbackState {
  type: 'success' | 'error';
  text: string;
}

export function Base64Tool() {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const handleEncode = () => {
    const result = encodeBase64(input);
    if (result.ok) {
      setOutput(result.output);
      setFeedback({ type: 'success', text: result.message });
    } else {
      setFeedback({ type: 'error', text: result.error });
    }
  };

  const handleDecode = () => {
    const result = decodeBase64(input);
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
      title="Base64 Encoder / Decoder"
      subtitle="UTF-8 safe Base64 encoding and decoding"
    >
      <div className={styles.toolbar}>
        <div className={styles.btnGroup}>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={handleEncode}
          >
            Encode
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={handleDecode}
          >
            Decode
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
          <label htmlFor="base64-input" className={styles.label}>
            Input
          </label>
          <textarea
            id="base64-input"
            className={styles.textarea}
            placeholder="Enter plain text or Base64 string..."
            value={input}
            onChange={(event) => setInput(event.target.value)}
            spellCheck={false}
          />
        </div>

        <div className={styles.fieldGroup}>
          <div className={styles.labelRow}>
            <label htmlFor="base64-output" className={styles.label}>
              Output
            </label>
            <CopyButton value={output} label="Copy output" />
          </div>
          <textarea
            id="base64-output"
            className={styles.textarea}
            value={output}
            readOnly
            placeholder="Converted result will appear here."
            spellCheck={false}
          />
        </div>
      </div>
    </Card>
  );
}
