import { useState } from 'react';
import { convertTimestamp } from '../../utils/toolkit';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import styles from './Toolkit.module.css';

type UnitMode = 'auto' | 'seconds' | 'milliseconds';

export function TimestampTool() {
  const [input, setInput] = useState(() =>
    String(Math.floor(Date.now() / 1000)),
  );
  const [unit, setUnit] = useState<UnitMode>('auto');

  const result = convertTimestamp(input, unit);

  const handleNow = () => {
    const nowSeconds = Math.floor(Date.now() / 1000);
    setUnit('auto');
    setInput(String(nowSeconds));
  };

  return (
    <Card
      title="Timestamp Converter"
      subtitle="Convert Unix seconds/milliseconds and ISO dates"
    >
      <div className={styles.toolbar}>
        <div className={styles.btnGroup} style={{ flex: 1, minWidth: '240px' }}>
          <input
            type="text"
            aria-label="Unix timestamp or date string"
            className={`${styles.input} ${styles.monoInput}`}
            style={{ flex: 1 }}
            placeholder="e.g. 1700000000 or 2026-12-13T14:00:00Z"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <select
            aria-label="Timestamp unit interpretation"
            className={styles.select}
            style={{ width: '150px' }}
            value={unit}
            onChange={(event) => setUnit(event.target.value as UnitMode)}
          >
            <option value="auto">Auto-detect</option>
            <option value="seconds">Seconds</option>
            <option value="milliseconds">Milliseconds</option>
          </select>
        </div>

        <button
          type="button"
          className={styles.primaryBtn}
          onClick={handleNow}
        >
          Current Timestamp
        </button>
      </div>

      {!result.ok ? (
        <div role="status" className={styles.feedbackError}>
          {result.error}
        </div>
      ) : (
        <div className={styles.kvGrid}>
          <div className={styles.kvCard}>
            <div className={styles.kvHeader}>
              <span className={styles.label}>Unix Seconds</span>
              <CopyButton value={String(result.data.seconds)} />
            </div>
            <span className={styles.monoValue}>{result.data.seconds}</span>
          </div>

          <div className={styles.kvCard}>
            <div className={styles.kvHeader}>
              <span className={styles.label}>Unix Milliseconds</span>
              <CopyButton value={String(result.data.milliseconds)} />
            </div>
            <span className={styles.monoValue}>{result.data.milliseconds}</span>
          </div>

          <div className={styles.kvCard}>
            <div className={styles.kvHeader}>
              <span className={styles.label}>ISO 8601 (UTC)</span>
              <CopyButton value={result.data.iso} />
            </div>
            <span className={styles.monoValue}>{result.data.iso}</span>
          </div>

          <div className={styles.kvCard}>
            <div className={styles.kvHeader}>
              <span className={styles.label}>Local Time</span>
              <CopyButton value={result.data.local} />
            </div>
            <span className={styles.monoValue}>{result.data.local}</span>
          </div>
        </div>
      )}
    </Card>
  );
}
