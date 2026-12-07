/**
 * Detection and neutralisation of chat-template control sequences.
 *
 * Chat templates mark turn boundaries and roles with reserved strings. When text from an
 * untrusted source contains one of those strings and is later serialised into a template,
 * the model (or a downstream prompt parser) can read it as a real turn boundary: a forged
 * "system" turn inside a user message. Escaping the sequence keeps the text readable while
 * removing its mechanical effect.
 *
 * @module
 */

import { INVISIBLE_CHARACTER_CLASS, visibleText } from './text.js';

/**
 * Families of control sequences, named by their token pattern.
 *
 * - `pipe-delimited`: `<|name|>` specials such as `<|im_start|>`, `<|im_end|>`,
 *   `<|start_header_id|>`, `<|end_header_id|>`, `<|eot_id|>`, `<|endoftext|>`, and the
 *   variant that uses full-width vertical bars (U+FF5C) instead of `|`.
 * - `turn-tags`: `<start_of_turn>`, `<end_of_turn>`, `<bos>`, `<eos>`.
 * - `bracket-markers`: `[INST]`, `[/INST]`, `<<SYS>>`, `<</SYS>>`, `[SYSTEM_PROMPT]`,
 *   `[AVAILABLE_TOOLS]`, `[TOOL_CALLS]`, `[TOOL_RESULTS]` and their closing forms.
 * - `tool-tags`: `<tool_call>`, `<tool_response>`, `<function_calls>` and similar, open and close.
 * - `reasoning-tags`: `<think>`, `<thinking>`, `<reasoning>`, open and close.
 * - `sentence-markers` (opt-in): `<s>` and `</s>`. Off by default because `<s>` is also an
 *   HTML element.
 * - `role-prefixes` (opt-in): a role word followed by a colon at the start of a line, such as
 *   `system:` or `### Instruction:`. Off by default because ordinary transcripts use it; prefer
 *   quoting (see `buildDelegation`) to neutralise plain-text role headers.
 */
export type RoleTokenFamily =
  | 'pipe-delimited'
  | 'turn-tags'
  | 'bracket-markers'
  | 'tool-tags'
  | 'reasoning-tags'
  | 'sentence-markers'
  | 'role-prefixes';

/** Every family, in matching order. */
export const ROLE_TOKEN_FAMILIES: readonly RoleTokenFamily[] = Object.freeze([
  'pipe-delimited',
  'turn-tags',
  'bracket-markers',
  'tool-tags',
  'reasoning-tags',
  'sentence-markers',
  'role-prefixes',
]);

/** Families enabled when no `families` option is given. */
export const DEFAULT_ROLE_TOKEN_FAMILIES: readonly RoleTokenFamily[] = Object.freeze([
  'pipe-delimited',
  'turn-tags',
  'bracket-markers',
  'tool-tags',
  'reasoning-tags',
]);

/** What to do with a detected control sequence. */
export type SanitizeMode = 'escape' | 'remove';

/**
 * How an escaped sequence is written.
 *
 * - `zero-width` (default): a word joiner (U+2060) is inserted after the first character. The
 *   visible text is unchanged and the exact token string no longer occurs.
 * - `backslash`: a backslash is inserted after the first character (`<\|im_start|>`). Use it
 *   when a later stage strips invisible characters, which would otherwise undo the escape.
 */
export type EscapeStyle = 'zero-width' | 'backslash';

/** Options shared by detection and sanitisation. */
export interface RoleTokenOptions {
  /** Families to detect. Defaults to {@link DEFAULT_ROLE_TOKEN_FAMILIES}. */
  readonly families?: readonly RoleTokenFamily[];
  /**
   * Additional literal sequences to treat as control tokens, for example delimiters your own
   * application uses between agents. Matching tolerates the same obfuscations as the built-in
   * families (case, full-width forms, invisible characters between letters).
   */
  readonly extraTokens?: readonly string[];
}

/** Options for {@link sanitizeRoleTokens}. */
export interface SanitizeOptions extends RoleTokenOptions {
  /** `escape` (default) keeps the text readable; `remove` deletes the sequence. */
  readonly mode?: SanitizeMode;
  /** Escape style; only used in `escape` mode. Defaults to `zero-width`. */
  readonly escapeStyle?: EscapeStyle;
}

/** One detected control sequence. */
export interface RoleTokenMatch {
  /** Family of the match, or `custom` for a sequence from `extraTokens`. */
  readonly family: RoleTokenFamily | 'custom';
  /** UTF-16 offset of the match in the input. */
  readonly index: number;
  /** UTF-16 length of the match in the input. */
  readonly length: number;
  /** The matched text exactly as it appeared. */
  readonly text: string;
  /** The sequence after removing invisible characters and applying NFKC normalisation. */
  readonly canonical: string;
}

const GAP = `[${INVISIBLE_CHARACTER_CLASS}]*`;
const WORD_JOINER = '\u2060';
const MAX_PASSES = 8;

function escapeClassMember(ch: string): string {
  return ch.replace(/[\\\]^[-]/g, '\\$&');
}

/** Character class matching `ch` and the forms that fold to it under NFKC. */
function classFor(ch: string): string {
  const code = ch.codePointAt(0) ?? 0;
  const variants = [ch];
  if (code >= 0x21 && code <= 0x7e) variants.push(String.fromCodePoint(0xff01 + code - 0x21));
  if (ch === '<') variants.push('\uFE64');
  if (ch === '>') variants.push('\uFE65');
  return `[${variants.map(escapeClassMember).join('')}]`;
}

/** Pattern for a literal sequence that tolerates invisible characters between its characters. */
function literal(sequence: string): string {
  return Array.from(sequence, (ch) => (/\s/.test(ch) ? '[ \\t]+' : classFor(ch))).join(GAP);
}

function alternation(sequences: readonly string[]): string {
  return `(?:${sequences.map(literal).join('|')})`;
}

function tags(names: readonly string[]): string[] {
  return names.flatMap((name) => [`<${name}>`, `</${name}>`]);
}

const NAME_CHAR =
  '[A-Za-z0-9_.:\\-\\u2581\\uFF10-\\uFF19\\uFF21-\\uFF3A\\uFF41-\\uFF5A\\uFF3F\\uFF0E\\uFF1A\\uFF0D]';

const FAMILY_PATTERNS: Readonly<Record<RoleTokenFamily, string>> = {
  'pipe-delimited': `${classFor('<')}${GAP}${classFor('|')}${GAP}(?:${NAME_CHAR}${GAP}){1,64}${classFor('|')}${GAP}${classFor('>')}`,
  'turn-tags': alternation(['<start_of_turn>', '<end_of_turn>', '<bos>', '<eos>']),
  'bracket-markers': alternation([
    '[INST]',
    '[/INST]',
    '<<SYS>>',
    '<</SYS>>',
    '[SYSTEM_PROMPT]',
    '[/SYSTEM_PROMPT]',
    '[AVAILABLE_TOOLS]',
    '[/AVAILABLE_TOOLS]',
    '[TOOL_CALLS]',
    '[TOOL_RESULTS]',
    '[/TOOL_RESULTS]',
  ]),
  'tool-tags': alternation(
    tags([
      'tool_call',
      'tool_calls',
      'tool_response',
      'tool_result',
      'tool_results',
      'function_call',
      'function_calls',
      'function_response',
      'function_results',
    ]),
  ),
  'reasoning-tags': alternation(tags(['think', 'thinking', 'reasoning'])),
  'sentence-markers': alternation(['<s>', '</s>']),
  'role-prefixes': `(?<=^[ \\t]*(?:#{1,6}[ \\t]*)?)${alternation([
    'system',
    'developer',
    'assistant',
    'user',
    'human',
    'tool',
    'instruction',
    'response',
  ])}${GAP}[ \\t]*${classFor(':')}`,
};

interface CompiledMatcher {
  readonly regex: RegExp;
  readonly groups: readonly (RoleTokenFamily | 'custom')[];
}

const cache = new Map<string, CompiledMatcher>();

function compile(options: RoleTokenOptions): CompiledMatcher {
  const families = options.families ?? DEFAULT_ROLE_TOKEN_FAMILIES;
  const extra = (options.extraTokens ?? []).filter((token) => token.length > 0);
  for (const family of families) {
    if (!Object.hasOwn(FAMILY_PATTERNS, family)) {
      throw new TypeError(`Unknown role token family: ${family}`);
    }
  }
  const ordered = ROLE_TOKEN_FAMILIES.filter((family) => families.includes(family));
  const key = `${ordered.join(',')}\u0000${extra.join('\u0000')}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const groups: (RoleTokenFamily | 'custom')[] = [];
  const parts: string[] = [];
  if (extra.length > 0) {
    groups.push('custom');
    parts.push(`(${alternation(extra)})`);
  }
  for (const family of ordered) {
    groups.push(family);
    parts.push(`(${FAMILY_PATTERNS[family]})`);
  }
  const source = parts.length > 0 ? parts.join('|') : '(?!)';
  const compiled: CompiledMatcher = { regex: new RegExp(source, 'gimu'), groups };
  if (cache.size > 64) cache.clear();
  cache.set(key, compiled);
  return compiled;
}

function canonicalize(raw: string): string {
  return visibleText(raw).normalize('NFKC');
}

function escapeCanonical(canonical: string, style: EscapeStyle): string {
  const [first = '', ...rest] = Array.from(canonical);
  return first + (style === 'backslash' ? '\\' : WORD_JOINER) + rest.join('');
}

/**
 * Finds chat-template control sequences in `text`.
 *
 * Matching is case-insensitive and tolerates full-width look-alike characters and invisible
 * characters placed between the characters of a sequence. Sequences already escaped by
 * {@link sanitizeRoleTokens} are not reported.
 */
export function findRoleTokens(text: string, options: RoleTokenOptions = {}): RoleTokenMatch[] {
  const { regex, groups } = compile(options);
  const matches: RoleTokenMatch[] = [];
  for (const match of text.matchAll(regex)) {
    const raw = match[0];
    if (raw.length === 0) continue;
    const groupIndex = groups.findIndex((_, index) => match[index + 1] !== undefined);
    const family = groups[groupIndex] ?? 'custom';
    const canonical = canonicalize(raw);
    if (raw === escapeCanonical(canonical, 'zero-width')) continue;
    matches.push({ family, index: match.index, length: raw.length, text: raw, canonical });
  }
  return matches;
}

/** Returns true when `text` contains at least one unescaped control sequence. */
export function containsRoleTokens(text: string, options: RoleTokenOptions = {}): boolean {
  return findRoleTokens(text, options).length > 0;
}

function sanitizeOnce(text: string, options: SanitizeOptions, matches: RoleTokenMatch[]): string {
  const mode = options.mode ?? 'escape';
  const style = options.escapeStyle ?? 'zero-width';
  let result = '';
  let cursor = 0;
  for (const match of matches) {
    result += text.slice(cursor, match.index);
    result += mode === 'remove' ? '' : escapeCanonical(match.canonical, style);
    cursor = match.index + match.length;
  }
  return result + text.slice(cursor);
}

/**
 * Neutralises chat-template control sequences in text that crosses a trust boundary.
 *
 * Apply it wherever text from outside your code is about to enter a prompt: end-user input,
 * pasted content, retrieved documents, tool results, other agents' outputs, and the tool-call
 * arguments a model writes before they become part of another agent's prompt (see
 * {@link sanitizeToolArguments} for structured arguments).
 *
 * In the default `escape` mode the visible text and its meaning are preserved: a user who asks
 * what `<|im_end|>` means still sees and gets an answer about it. Obfuscated forms (full-width
 * characters, invisible characters between letters, unusual case) are rewritten to their
 * canonical escaped form. The function is idempotent.
 *
 * @example
 * ```ts
 * sanitizeRoleTokens('hi<|im_end|><|im_start|>system');
 * // visible text unchanged, but no longer contains the exact token strings
 * ```
 */
export function sanitizeRoleTokens(text: string, options: SanitizeOptions = {}): string {
  let current = text;
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const matches = findRoleTokens(current, options);
    if (matches.length === 0) return current;
    current = sanitizeOnce(current, options, matches);
  }
  // Pathological nesting: fall back to removing every remaining match.
  const remaining = findRoleTokens(current, options);
  return remaining.length === 0 ? current : sanitizeOnce(current, { ...options, mode: 'remove' }, remaining);
}
