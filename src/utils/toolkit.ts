export interface JsonResult {
  ok: true;
  output: string;
  message: string;
}

export interface ErrorResult {
  ok: false;
  error: string;
}

export type ToolResult = JsonResult | ErrorResult;

export function formatJson(input: string, indent = 2): ToolResult {
  if (!input.trim()) {
    return { ok: false, error: 'Enter JSON input to format.' };
  }
  try {
    const parsed: unknown = JSON.parse(input);
    return {
      ok: true,
      output: JSON.stringify(parsed, null, indent),
      message: 'Valid JSON formatted.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }
}

export function minifyJson(input: string): ToolResult {
  if (!input.trim()) {
    return { ok: false, error: 'Enter JSON input to minify.' };
  }
  try {
    const parsed: unknown = JSON.parse(input);
    return {
      ok: true,
      output: JSON.stringify(parsed),
      message: 'Valid JSON minified.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }
}

export function validateJson(input: string): ToolResult {
  if (!input.trim()) {
    return { ok: false, error: 'Enter JSON input to validate.' };
  }
  try {
    const parsed: unknown = JSON.parse(input);
    const kind = Array.isArray(parsed)
      ? `array (${parsed.length} items)`
      : parsed === null
        ? 'null'
        : typeof parsed;
    return {
      ok: true,
      output: input,
      message: `Valid JSON (${kind}).`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }
}

export function generateUuidV4(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

export function generateUuids(count: number): string[] {
  const safeCount = Math.min(Math.max(Math.floor(count), 1), 50);
  return Array.from({ length: safeCount }, () => generateUuidV4());
}

export function encodeBase64(input: string): ToolResult {
  try {
    const bytes = new TextEncoder().encode(input);
    let binary = '';
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return {
      ok: true,
      output: btoa(binary),
      message: 'Encoded to Base64.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to encode Base64.',
    };
  }
}

export function decodeBase64(input: string): ToolResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter Base64 text to decode.' };
  }
  try {
    const binary = atob(trimmed);
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return {
      ok: true,
      output: decoded,
      message: 'Decoded from Base64.',
    };
  } catch {
    return {
      ok: false,
      error: 'Invalid Base64 or non-UTF-8 byte sequence.',
    };
  }
}

export function encodeUrl(input: string): ToolResult {
  try {
    return {
      ok: true,
      output: encodeURIComponent(input),
      message: 'URL-encoded component.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to encode URL.',
    };
  }
}

export function decodeUrl(input: string): ToolResult {
  if (!input) {
    return { ok: false, error: 'Enter URL-encoded text to decode.' };
  }
  try {
    return {
      ok: true,
      output: decodeURIComponent(input),
      message: 'URL-decoded component.',
    };
  } catch {
    return {
      ok: false,
      error: 'Malformed URL-encoded sequence.',
    };
  }
}

export interface TimestampDetails {
  seconds: number;
  milliseconds: number;
  iso: string;
  utc: string;
  local: string;
  unitDetected: 'seconds' | 'milliseconds' | 'date';
}

export type TimestampResult =
  | { ok: true; data: TimestampDetails }
  | { ok: false; error: string };

export function convertTimestamp(
  rawInput: string,
  unitOverride: 'auto' | 'seconds' | 'milliseconds' = 'auto',
): TimestampResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Enter a Unix timestamp or ISO/date string.',
    };
  }

  let date: Date;
  let unitDetected: TimestampDetails['unitDetected'] = 'date';

  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric)) {
      return { ok: false, error: 'Timestamp is out of range.' };
    }
    const useMs =
      unitOverride === 'milliseconds' ||
      (unitOverride === 'auto' && Math.abs(numeric) >= 1e11);
    unitDetected = useMs ? 'milliseconds' : 'seconds';
    const ms = useMs ? numeric : numeric * 1000;
    date = new Date(ms);
  } else {
    date = new Date(trimmed);
  }

  if (Number.isNaN(date.getTime())) {
    return {
      ok: false,
      error: 'Unrecognized timestamp or date format.',
    };
  }

  const milliseconds = date.getTime();
  return {
    ok: true,
    data: {
      seconds: Math.floor(milliseconds / 1000),
      milliseconds,
      iso: date.toISOString(),
      utc: date.toUTCString(),
      local: date.toLocaleString(),
      unitDetected,
    },
  };
}

export interface RegexMatchItem {
  index: number;
  match: string;
  groups: string[];
}

export type RegexResult =
  | { ok: true; matches: RegexMatchItem[] }
  | { ok: false; error: string };

export function runRegexTest(
  pattern: string,
  flags: string,
  testText: string,
): RegexResult {
  if (!pattern) {
    return { ok: true, matches: [] };
  }

  let regex: RegExp;
  try {
    regex = new RegExp(pattern, flags);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid regular expression.',
    };
  }

  const matches: RegexMatchItem[] = [];
  if (regex.global) {
    let current = regex.exec(testText);
    let safety = 0;
    while (current !== null && safety < 500) {
      matches.push({
        index: current.index,
        match: current[0],
        groups: current.slice(1).map((g) => g ?? ''),
      });
      if (current[0] === '') {
        regex.lastIndex += 1;
      }
      current = regex.exec(testText);
      safety += 1;
    }
  } else {
    const single = regex.exec(testText);
    if (single !== null) {
      matches.push({
        index: single.index,
        match: single[0],
        groups: single.slice(1).map((g) => g ?? ''),
      });
    }
  }

  return { ok: true, matches };
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface ColorBundle {
  hex: string;
  rgb: RgbColor;
  hsl: HslColor;
  rgbString: string;
  hslString: string;
}

export function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
  const toHex = (v: number) => clamp(v).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function hexToRgb(hex: string): RgbColor | null {
  const normalized = normalizeHex(hex);
  if (!normalized) {
    return null;
  }
  const value = normalized.slice(1);
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (delta !== 0) {
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / delta + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / delta + 2;
        break;
      default:
        h = (rn - gn) / delta + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb({ h, s, l }: HslColor): RgbColor {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = Math.min(100, Math.max(0, s)) / 100;
  const ln = Math.min(100, Math.max(0, l)) / 100;

  if (sn === 0) {
    const v = Math.round(ln * 255);
    return { r: v, g: v, b: v };
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;

  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

export function bundleFromRgb(rgb: RgbColor): ColorBundle {
  const clamped: RgbColor = {
    r: Math.min(255, Math.max(0, Math.round(rgb.r))),
    g: Math.min(255, Math.max(0, Math.round(rgb.g))),
    b: Math.min(255, Math.max(0, Math.round(rgb.b))),
  };
  const hex = rgbToHex(clamped);
  const hsl = rgbToHsl(clamped);
  return {
    hex,
    rgb: clamped,
    hsl,
    rgbString: `rgb(${clamped.r}, ${clamped.g}, ${clamped.b})`,
    hslString: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
  };
}
