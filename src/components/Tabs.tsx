import { useRef, type KeyboardEvent } from 'react';
import { getTabId, getTabPanelId } from '../utils/tabIds';
import styles from './Tabs.module.css';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  badge?: string | number;
  disabled?: boolean;
}

interface TabsProps<T extends string> {
  items: readonly TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  idPrefix: string;
  className?: string;
}

export function Tabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  idPrefix,
  className,
}: TabsProps<T>) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabledIndices = items
      .map((item, idx) => (item.disabled ? -1 : idx))
      .filter((idx) => idx !== -1);

    if (enabledIndices.length === 0) return;

    const currentEnabledPos = enabledIndices.indexOf(index);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      const nextPos =
        currentEnabledPos === -1
          ? 0
          : (currentEnabledPos + 1) % enabledIndices.length;
      nextIndex = enabledIndices[nextPos] ?? null;
    } else if (event.key === 'ArrowLeft') {
      const prevPos =
        currentEnabledPos === -1
          ? enabledIndices.length - 1
          : (currentEnabledPos - 1 + enabledIndices.length) %
            enabledIndices.length;
      nextIndex = enabledIndices[prevPos] ?? null;
    } else if (event.key === 'Home') {
      nextIndex = enabledIndices[0] ?? null;
    } else if (event.key === 'End') {
      nextIndex = enabledIndices[enabledIndices.length - 1] ?? null;
    }

    if (nextIndex === null) return;
    const nextItem = items[nextIndex];
    if (!nextItem) return;

    event.preventDefault();
    onChange(nextItem.id);
    buttonRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      className={`${styles.tabList} ${className ?? ''}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {items.map((item, index) => {
        const selected = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            id={getTabId(idPrefix, item.id)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={getTabPanelId(idPrefix, item.id)}
            tabIndex={selected ? 0 : -1}
            disabled={item.disabled}
            className={`${styles.tab} ${selected ? styles.tabActive : ''}`}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span className={styles.badge}>{item.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
