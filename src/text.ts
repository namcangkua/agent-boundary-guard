/**
 * Small text utilities shared by the library modules.
 *
 * @module
 */

/**
 * Regular-expression character-class body (without the brackets) for code points that
 * render as nothing, or almost nothing, in most interfaces and are commonly used to split
 * or hide text: soft hyphen, combining grapheme joiner, Arabic letter mark, Mongolian
 * vowel separator, zero-width characters, directional marks, bidirectional embeddings,
 * overrides and isolates, word joiner and invisible operators, variation selectors,
 * byte order mark, and the Unicode tag block.
 *
 * Use it with the `u` flag.
 */
export const INVISIBLE_CHARACTER_CLASS =
  '\\u00AD\\u034F\\u061C\\u180E\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u206F\\uFE00-\\uFE0F\\uFEFF\\u{E0000}-\\u{E007F}';

// The class lists combining marks and variation selectors on purpose, as single code points.
// eslint-disable-next-line no-misleading-character-class
const INVISIBLE_GLOBAL = new RegExp(`[${INVISIBLE_CHARACTER_CLASS}]`, 'gu');

/**
 * Returns `text` with invisible formatting characters removed: what a reader would see.
 *
 * Useful for comparing an escaped string with its original, since the default escape style
 * of {@link sanitizeRoleTokens} inserts an invisible word joiner.
 */
export function visibleText(text: string): string {
  return text.replace(INVISIBLE_GLOBAL, '');
}

/** Line breaks that common renderers and models treat as a new line. */
const LINE_BREAK = /\r\n|[\n\r\v\f\u0085\u2028\u2029]/;

/** Splits text on every kind of line break, including the Unicode separators. */
export function splitLines(text: string): string[] {
  return text.split(LINE_BREAK);
}

/** Removes common leading indentation and surrounding blank lines from a block of text. */
export function dedent(text: string): string {
  const lines = splitLines(text);
  while (lines.length > 0 && (lines[0] ?? '').trim() === '') lines.shift();
  while (lines.length > 0 && (lines[lines.length - 1] ?? '').trim() === '') lines.pop();
  let indent = Number.POSITIVE_INFINITY;
  for (const line of lines) {
    if (line.trim() === '') continue;
    const match = /^[ \t]*/.exec(line);
    indent = Math.min(indent, match ? match[0].length : 0);
  }
  if (!Number.isFinite(indent)) indent = 0;
  return lines.map((line) => line.slice(indent).trimEnd()).join('\n');
}
