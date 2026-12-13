import { useEffect, useRef, useState } from 'react';
import type { RegexResult } from '../../utils/toolkit';
import type {
  RegexWorkerRequest,
  RegexWorkerResponse,
} from '../../workers/regexWorker';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import styles from './Toolkit.module.css';

const AVAILABLE_FLAGS = ['g', 'i', 'm'] as const;
const WORKER_TIMEOUT_MS = 350;
const DEBOUNCE_MS = 150;

export function RegexTool() {
  const [pattern, setPattern] = useState('([a-z]+)-(\\d+)');
  const [flags, setFlags] = useState<string[]>(['g', 'i']);
  const [testText, setTestText] = useState(
    'release-104 and build-208 passed verification',
  );
  const [result, setResult] = useState<RegexResult>({ ok: true, matches: [] });
  const [isEvaluating, setIsEvaluating] = useState(false);

  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const timeoutRef = useRef<number | null>(null);

  const toggleFlag = (flag: string) => {
    setFlags((prev) =>
      prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag],
    );
  };

  useEffect(() => {
    const flagString = flags.join('');

    const debounceTimer = window.setTimeout(() => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }

      if (!workerRef.current) {
        workerRef.current = new Worker(
          new URL('../../workers/regexWorker.ts', import.meta.url),
          { type: 'module' },
        );
      }

      const worker = workerRef.current;
      const reqId = ++requestIdRef.current;
      setIsEvaluating(true);

      const handleMessage = (event: MessageEvent<RegexWorkerResponse>) => {
        if (event.data.id !== reqId) {
          return;
        }
        if (timeoutRef.current !== null) {
          window.clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
        setResult(event.data.result);
        setIsEvaluating(false);
      };

      const handleError = () => {
        if (timeoutRef.current !== null) {
          window.clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
        setResult({
          ok: false,
          error: 'Regex worker encountered an execution error.',
        });
        setIsEvaluating(false);
      };

      worker.onmessage = handleMessage;
      worker.onerror = handleError;

      timeoutRef.current = window.setTimeout(() => {
        timeoutRef.current = null;
        if (requestIdRef.current !== reqId) {
          return;
        }
        worker.terminate();
        workerRef.current = null;
        setResult({
          ok: false,
          error:
            'Regular expression timed out (possible catastrophic backtracking).',
        });
        setIsEvaluating(false);
      }, WORKER_TIMEOUT_MS);

      const payload: RegexWorkerRequest = {
        id: reqId,
        pattern,
        flags: flagString,
        testText,
      };
      worker.postMessage(payload);
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(debounceTimer);
    };
  }, [pattern, flags, testText]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  return (
    <Card
      title="Regex Tester"
      subtitle="Isolated Web Worker evaluation with timeout protection"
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
              {isEvaluating
                ? 'Evaluating...'
                : `Matches (${result.ok ? result.matches.length : 0})`}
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
