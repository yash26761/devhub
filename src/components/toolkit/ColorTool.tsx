import { useState } from 'react';
import {
  bundleFromRgb,
  hexToRgb,
  hslToRgb,
  type ColorBundle,
} from '../../utils/toolkit';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import styles from './Toolkit.module.css';

const INITIAL_BUNDLE = bundleFromRgb({ r: 0, g: 113, b: 227 });

export function ColorTool() {
  const [bundle, setBundle] = useState<ColorBundle>(INITIAL_BUNDLE);
  const [hexInput, setHexInput] = useState(INITIAL_BUNDLE.hex);
  const [error, setError] = useState<string | null>(null);

  const handleHexChange = (raw: string) => {
    setHexInput(raw);
    const rgb = hexToRgb(raw);
    if (!rgb) {
      setError('Enter a valid 3- or 6-digit HEX color (e.g. #0071E3).');
      return;
    }
    setError(null);
    setBundle(bundleFromRgb(rgb));
  };

  const handleRgbPart = (channel: 'r' | 'g' | 'b', raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 255) {
      setError('RGB channels must be integers between 0 and 255.');
      return;
    }
    setError(null);
    const next = bundleFromRgb({ ...bundle.rgb, [channel]: parsed });
    setBundle(next);
    setHexInput(next.hex);
  };

  const handleHslPart = (channel: 'h' | 's' | 'l', raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    const max = channel === 'h' ? 360 : 100;
    if (Number.isNaN(parsed) || parsed < 0 || parsed > max) {
      setError(
        channel === 'h'
          ? 'Hue must be between 0 and 360.'
          : 'Saturation and Lightness must be between 0 and 100.',
      );
      return;
    }
    setError(null);
    const nextHsl = { ...bundle.hsl, [channel]: parsed };
    const nextRgb = hslToRgb(nextHsl);
    const next = bundleFromRgb(nextRgb);
    setBundle(next);
    setHexInput(next.hex);
  };

  return (
    <Card
      title="Color Converter"
      subtitle="Synchronized HEX, RGB, and HSL conversion with live preview"
    >
      <div
        className={styles.colorPreview}
        style={{ backgroundColor: bundle.hex }}
        aria-label={`Color preview ${bundle.hex}`}
      />

      {error && (
        <div role="status" className={styles.feedbackError}>
          {error}
        </div>
      )}

      <div className={styles.kvGrid}>
        <div className={styles.kvCard}>
          <div className={styles.kvHeader}>
            <label htmlFor="color-hex" className={styles.label}>
              HEX
            </label>
            <CopyButton value={bundle.hex} />
          </div>
          <input
            id="color-hex"
            type="text"
            className={`${styles.input} ${styles.monoInput}`}
            value={hexInput}
            onChange={(event) => handleHexChange(event.target.value)}
            spellCheck={false}
          />
        </div>

        <div className={styles.kvCard}>
          <div className={styles.kvHeader}>
            <span className={styles.label}>CSS Strings</span>
            <CopyButton value={bundle.rgbString} label="Copy RGB" />
          </div>
          <div className={styles.monoValue}>{bundle.rgbString}</div>
          <div className={styles.monoValue}>{bundle.hslString}</div>
        </div>

        <div className={styles.kvCard}>
          <div className={styles.kvHeader}>
            <span className={styles.label}>RGB (0–255)</span>
            <CopyButton value={bundle.rgbString} />
          </div>
          <div className={styles.numberRow}>
            <input
              type="number"
              min={0}
              max={255}
              aria-label="Red"
              className={`${styles.input} ${styles.monoInput}`}
              value={bundle.rgb.r}
              onChange={(event) => handleRgbPart('r', event.target.value)}
            />
            <input
              type="number"
              min={0}
              max={255}
              aria-label="Green"
              className={`${styles.input} ${styles.monoInput}`}
              value={bundle.rgb.g}
              onChange={(event) => handleRgbPart('g', event.target.value)}
            />
            <input
              type="number"
              min={0}
              max={255}
              aria-label="Blue"
              className={`${styles.input} ${styles.monoInput}`}
              value={bundle.rgb.b}
              onChange={(event) => handleRgbPart('b', event.target.value)}
            />
          </div>
        </div>

        <div className={styles.kvCard}>
          <div className={styles.kvHeader}>
            <span className={styles.label}>HSL (H 0–360, S/L 0–100)</span>
            <CopyButton value={bundle.hslString} />
          </div>
          <div className={styles.numberRow}>
            <input
              type="number"
              min={0}
              max={360}
              aria-label="Hue"
              className={`${styles.input} ${styles.monoInput}`}
              value={bundle.hsl.h}
              onChange={(event) => handleHslPart('h', event.target.value)}
            />
            <input
              type="number"
              min={0}
              max={100}
              aria-label="Saturation"
              className={`${styles.input} ${styles.monoInput}`}
              value={bundle.hsl.s}
              onChange={(event) => handleHslPart('s', event.target.value)}
            />
            <input
              type="number"
              min={0}
              max={100}
              aria-label="Lightness"
              className={`${styles.input} ${styles.monoInput}`}
              value={bundle.hsl.l}
              onChange={(event) => handleHslPart('l', event.target.value)}
            />
          </div>
        </div>
      </div>
    </Card>
  );
}
