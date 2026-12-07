/**
 * Handling of characters that carry text a reader cannot see.
 *
 * Code points in the Unicode tag block (U+E0000 to U+E007F) mirror printable ASCII but render
 * as nothing, so a document can carry an instruction that a person reviewing it never sees
 * while a model still receives it. Bidirectional controls can make text display in a
 * different order from the order a model reads it in.
 *
 * Run {@link stripHiddenCharacters} before {@link sanitizeRoleTokens}: stripping zero-width
 * characters after escaping would undo the default escape style.
 *
 * @module
 */

/** Options for {@link stripHiddenCharacters}. */
export interface HiddenCharacterOptions {
  /**
   * Remove Unicode tag characters (U+E0000 to U+E007F). Default `true`.
   * Note: subdivision flag emoji are built from tag characters and lose their flag.
   */
  readonly tags?: boolean;
  /**
   * Remove bidirectional embedding, override and isolate controls and directional marks.
   * Default `false`, because right-to-left text can use them legitimately.
   */
  readonly bidiControls?: boolean;
  /**
   * Remove zero-width spaces, joiners, the word joiner, the byte order mark and soft hyphens.
   * Default `false`, because some scripts and emoji sequences need joiners.
   */
  readonly zeroWidth?: boolean;
}

const TAGS = /[\u{E0000}-\u{E007F}]/gu;
const BIDI = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
const ZERO_WIDTH = /[\u00AD\u200B-\u200D\u2060\uFEFF]/g;

/** Removes the selected kinds of hidden characters from `text`. */
export function stripHiddenCharacters(text: string, options: HiddenCharacterOptions = {}): string {
  let result = text;
  if (options.tags ?? true) result = result.replace(TAGS, '');
  if (options.bidiControls ?? false) result = result.replace(BIDI, '');
  if (options.zeroWidth ?? false) result = result.replace(ZERO_WIDTH, '');
  return result;
}

/** Summary produced by {@link inspectHiddenCharacters}. */
export interface HiddenCharacterReport {
  /** Number of tag characters. */
  readonly tagCount: number;
  /**
   * The ASCII text the tag characters spell out, for audit logs. Never feed this back into a
   * prompt: it is exactly the hidden content you are trying to keep out.
   */
  readonly tagText: string;
  /** Number of bidirectional controls and marks. */
  readonly bidiCount: number;
  /** Number of zero-width characters and soft hyphens. */
  readonly zeroWidthCount: number;
}

/** Counts hidden characters and decodes tag-character text, for logging and review. */
export function inspectHiddenCharacters(text: string): HiddenCharacterReport {
  let tagText = '';
  let tagCount = 0;
  for (const match of text.matchAll(TAGS)) {
    tagCount += 1;
    const code = (match[0].codePointAt(0) ?? 0xe0000) - 0xe0000;
    if (code >= 0x20 && code <= 0x7e) tagText += String.fromCharCode(code);
  }
  return {
    tagCount,
    tagText,
    bidiCount: text.match(BIDI)?.length ?? 0,
    zeroWidthCount: text.match(ZERO_WIDTH)?.length ?? 0,
  };
}
