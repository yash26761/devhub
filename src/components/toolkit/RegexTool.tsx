import { useState } from 'react';
import { runRegexTest } from '../../utils/toolkit';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import styles from './Toolkit.module.css';

const AVAILABLE_FLAGS = ['g', 'i', 'm'] as const;

export function RegexTool() {
  const [pattern, setPattern] = useState('([a-z]+)-(\\d+)');
  const [flags, setFlags] = useState<string[]>(['g', 'i']);
  const [testText, setTestText] = useState(
    'release-104 and build-208 passed verification',
  );

  const toggleFlag = (flag: string) => {
    setFlags((prev) =>
      prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag],
    );
  };

  const flagString = flags.join('');
  const result = runRegexTest(pattern, flagString, testText);

  return (
    <Card
      title="Regex Tester"
      subtitle="Test JavaScript regular expressions and inspect capture groups"
    >
      <div className={styles.toolbar}>
        <div className={styles.btnGroup} style={{ flex: 1, minWidth: '240px' }}>
          <input
            type="text"
            aria-label="Regular expression pattern"
            className={`${styles.input} ${styles.monoInput}`}
            style={{ flex: 1 }}
            placeholder="Enter regex pattern..."
            value={pattern}
            onChange={(event) => setPattern(event.target.value)}
            spellCheck={false}
          />
        </div>

        <div className={styles.flagGroup} role="group" aria-label="Regex flags">
          {AVAILABLE_FLAGS.map((flag) => {
            const active = flags.includes(flag);
            return (
              <button
                key={flag}
                type="button"
                className={`${styles.flagBtn} ${active ? styles.flagBtnActive : ''}`}
                onClick={() => toggleFlag(flag)}
                aria-pressed={active}
              >
                {flag}
              </button>
            );
          })}
        </div>
      </div>

      {!result.ok && (
        <div role="status" className={styles.feedbackError}>
          {result.error}
        </div>
      )}

      <div className={styles.splitGrid}>
        <div className={styles.fieldGroup}>
          <label htmlFor="regex-text" className={styles.label}>
            Test String
          </label>
          <textarea
            id="regex-text"
            className={styles.textarea}
            placeholder="Enter text to test against..."
            value={testText}
            onChange={(event) => setTestText(event.target.value)}
            spellCheck={false}
          />
        </div>

        <div className={styles.fieldGroup}>
          <div className={styles.labelRow}>
            <span className={styles.label}>
              Matches ({result.ok ? result.matches.length : 0})
            </span>
          </div>

          {result.ok && result.matches.length === 0 && (
            <div className={styles.listRow}>
              <span className={styles.subheading}>No matches found.</span>
            </div>
          )}

          {result.ok && result.matches.length > 0 && (
            <div className={styles.list}>
              {result.matches.map((item, idx) => (
                <div key={`${item.index}-${idx}`} className={styles.listRow}>
                  <div>
                    <div className={styles.monoValue}>{item.match || '""'}</div>
                    <div className={styles.subheading}>
                      Index {item.index}
                      {item.groups.length > 0
                        ? ` · Groups: [${item.groups.join(', ')}]`
                        : ''}
                    </div>
                  </div>
                  <CopyButton value={item.match} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
