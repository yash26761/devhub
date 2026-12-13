import { useEffect, useState } from 'react';
import styles from './CopyButton.module.css';

interface CopyButtonProps {
  value: string;
  label?: string;
  disabled?: boolean;
}

export function CopyButton({
  value,
  label = 'Copy',
  disabled = false,
}: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    if (status === 'idle') {
      return;
    }
    const timer = window.setTimeout(() => setStatus('idle'), 1600);
    return () => window.clearTimeout(timer);
  }, [status]);

  const handleCopy = async () => {
    if (!value || disabled) {
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  };

  const buttonText =
    status === 'copied'
      ? 'Copied'
      : status === 'error'
        ? 'Copy failed'
        : label;

  return (
    <button
      type="button"
      className={`${styles.copyBtn} ${status === 'copied' ? styles.copied : ''}`}
      onClick={handleCopy}
      disabled={disabled || !value}
    >
      {buttonText}
    </button>
  );
}
