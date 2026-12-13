import styles from './ProgressBar.module.css';

interface ProgressBarProps {
  value: number;
  max?: number;
  label: string;
  tone?: 'accent' | 'success' | 'warning';
  className?: string;
}

export function ProgressBar({
  value,
  max = 100,
  label,
  tone = 'accent',
  className,
}: ProgressBarProps) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safeValue = Number.isFinite(value)
    ? Math.min(safeMax, Math.max(0, value))
    : 0;
  const percent = Math.round((safeValue / safeMax) * 100);
  const toneClass =
    tone === 'success'
      ? styles.success
      : tone === 'warning'
        ? styles.warning
        : '';

  return (
    <div
      className={`${styles.track} ${className ?? ''}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={Math.round(safeValue)}
      aria-valuetext={`${percent}%`}
    >
      <div
        className={`${styles.fill} ${toneClass}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
