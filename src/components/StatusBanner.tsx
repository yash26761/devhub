import styles from './StatusBanner.module.css';

export interface StatusBannerProps {
  type: 'success' | 'error' | 'info';
  text: string;
  onDismiss?: () => void;
  className?: string;
}

export function StatusBanner({
  type,
  text,
  onDismiss,
  className,
}: StatusBannerProps) {
  const toneClass =
    type === 'error'
      ? styles.error
      : type === 'info'
        ? styles.info
        : styles.success;

  return (
    <div
      className={`${styles.banner} ${toneClass} ${className ?? ''}`}
      role={type === 'error' ? 'alert' : 'status'}
      aria-live={type === 'error' ? 'assertive' : 'polite'}
    >
      <span>{text}</span>
      {onDismiss && (
        <button
          type="button"
          className={styles.dismissBtn}
          onClick={onDismiss}
          aria-label="Dismiss notification"
        >
          ×
        </button>
      )}
    </div>
  );
}
