import { useState } from 'react';
import { generateUuids } from '../../utils/toolkit';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import styles from './Toolkit.module.css';

export function UuidTool() {
  const [count, setCount] = useState(5);
  const [uuids, setUuids] = useState<string[]>(() => generateUuids(5));

  const handleGenerate = () => {
    setUuids(generateUuids(count));
  };

  const handleCountChange = (rawValue: string) => {
    const parsed = Number.parseInt(rawValue, 10);
    if (Number.isNaN(parsed)) {
      setCount(1);
      return;
    }
    setCount(Math.min(50, Math.max(1, parsed)));
  };

  const allText = uuids.join('\n');

  return (
    <Card
      title="UUID v4 Generator"
      subtitle="Cryptographically random UUIDs via Web Crypto API"
    >
      <div className={styles.toolbar}>
        <div className={styles.btnGroup}>
          <label htmlFor="uuid-count" className={styles.label}>
            Quantity
          </label>
          <input
            id="uuid-count"
            type="number"
            min={1}
            max={50}
            className={styles.input}
            style={{ width: '88px' }}
            value={count}
            onChange={(event) => handleCountChange(event.target.value)}
          />
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={handleGenerate}
          >
            Generate
          </button>
        </div>

        <CopyButton value={allText} label="Copy all" />
      </div>

      <div className={styles.list} aria-live="polite">
        {uuids.map((id, index) => (
          <div key={`${id}-${index}`} className={styles.listRow}>
            <span className={styles.monoValue}>{id}</span>
            <CopyButton value={id} />
          </div>
        ))}
      </div>
    </Card>
  );
}
