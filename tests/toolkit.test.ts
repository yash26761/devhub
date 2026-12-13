import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bundleFromRgb,
  convertTimestamp,
  decodeBase64,
  decodeUrl,
  encodeBase64,
  encodeUrl,
  formatJson,
  generateUuids,
  generateUuidV4,
  hexToRgb,
  hslToRgb,
  minifyJson,
  normalizeHex,
  runRegexTest,
  validateJson,
} from '../src/utils/toolkit.ts';

test('JSON formatter, minifier, and validator', () => {
  const formatted = formatJson('{"a":1,"b":[2,3]}');
  assert.equal(formatted.ok, true);
  if (formatted.ok) {
    assert.equal(formatted.output, '{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}');
  }

  const minified = minifyJson('{\n  "a": 1,\n  "b": true\n}');
  assert.equal(minified.ok, true);
  if (minified.ok) {
    assert.equal(minified.output, '{"a":1,"b":true}');
  }

  const valid = validateJson('[1, 2, 3]');
  assert.equal(valid.ok, true);

  const invalid = formatJson('{bad json}');
  assert.equal(invalid.ok, false);

  const empty = validateJson('   ');
  assert.equal(empty.ok, false);
});

test('UUID v4 generator produces valid v4 UUIDs and respects count bounds', () => {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const single = generateUuidV4();
  assert.match(single, uuidRegex);

  const batch = generateUuids(5);
  assert.equal(batch.length, 5);
  assert.equal(new Set(batch).size, 5);
  for (const id of batch) {
    assert.match(id, uuidRegex);
  }

  assert.equal(generateUuids(0).length, 1);
  assert.equal(generateUuids(200).length, 50);
});

test('Base64 encoder and decoder handle UTF-8 and invalid input safely', () => {
  const sample = 'DEVHUB — hello 🚀';
  const encoded = encodeBase64(sample);
  assert.equal(encoded.ok, true);
  if (encoded.ok) {
    const decoded = decodeBase64(encoded.output);
    assert.equal(decoded.ok, true);
    if (decoded.ok) {
      assert.equal(decoded.output, sample);
    }
  }

  const invalid = decodeBase64('not!valid@base64===');
  assert.equal(invalid.ok, false);

  const empty = decodeBase64('   ');
  assert.equal(empty.ok, false);
});

test('URL encoder and decoder handle components and malformed sequences', () => {
  const raw = 'https://devhub.local/search?q=hello world&tag=a+b';
  const encoded = encodeUrl(raw);
  assert.equal(encoded.ok, true);
  if (encoded.ok) {
    const decoded = decodeUrl(encoded.output);
    assert.equal(decoded.ok, true);
    if (decoded.ok) {
      assert.equal(decoded.output, raw);
    }
  }

  const invalid = decodeUrl('%E0%A4%A');
  assert.equal(invalid.ok, false);
});

test('Timestamp converter handles seconds, milliseconds, ISO strings, and invalid input', () => {
  const fromSec = convertTimestamp('1700000000', 'seconds');
  assert.equal(fromSec.ok, true);
  if (fromSec.ok) {
    assert.equal(fromSec.data.seconds, 1700000000);
    assert.equal(fromSec.data.milliseconds, 1700000000000);
    assert.equal(fromSec.data.iso, '2023-11-14T22:13:20.000Z');
  }

  const fromAutoMs = convertTimestamp('1700000000000', 'auto');
  assert.equal(fromAutoMs.ok, true);
  if (fromAutoMs.ok) {
    assert.equal(fromAutoMs.data.unitDetected, 'milliseconds');
    assert.equal(fromAutoMs.data.seconds, 1700000000);
  }

  const fromIso = convertTimestamp('2026-12-13T14:00:00.000Z');
  assert.equal(fromIso.ok, true);
  if (fromIso.ok) {
    assert.equal(fromIso.data.iso, '2026-12-13T14:00:00.000Z');
  }

  const invalid = convertTimestamp('not-a-timestamp');
  assert.equal(invalid.ok, false);
});

test('Regex tester finds matches, capture groups, and handles invalid patterns', () => {
  const result = runRegexTest('(\\w+)=(\\d+)', 'g', 'a=10 b=25');
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.matches.length, 2);
    assert.equal(result.matches[0]?.match, 'a=10');
    assert.deepEqual(result.matches[0]?.groups, ['a', '10']);
    assert.equal(result.matches[1]?.index, 5);
  }

  const zeroWidth = runRegexTest('a*', 'g', 'aba');
  assert.equal(zeroWidth.ok, true);

  const invalid = runRegexTest('[unclosed', 'g', 'test');
  assert.equal(invalid.ok, false);
});

test('Color converter converts between HEX, RGB, and HSL accurately', () => {
  assert.equal(normalizeHex('#07f'), '#0077FF');
  assert.equal(normalizeHex('invalid'), null);

  const rgb = hexToRgb('#0071E3');
  assert.deepEqual(rgb, { r: 0, g: 113, b: 227 });

  if (rgb) {
    const bundle = bundleFromRgb(rgb);
    assert.equal(bundle.hex, '#0071E3');
    assert.equal(bundle.rgbString, 'rgb(0, 113, 227)');
    assert.equal(bundle.hsl.h, 210);
    assert.equal(bundle.hsl.s, 100);
    assert.equal(bundle.hsl.l, 45);
  }

  const fromHsl = hslToRgb({ h: 0, s: 100, l: 50 });
  assert.deepEqual(fromHsl, { r: 255, g: 0, b: 0 });
});
