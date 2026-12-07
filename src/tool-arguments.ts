/**
 * Neutralising control sequences inside structured tool-call arguments.
 *
 * A model can write control sequences into tool-call arguments that never appeared literally
 * in its input: it may decode HTML entities, assemble a token from a description, or copy a
 * retrieved document. When those arguments become another agent's prompt, a forged turn
 * boundary crosses from one agent to the next. Sanitise arguments as soon as the tool call is
 * parsed, before any consumer reads them.
 *
 * @module
 */

import { findRoleTokens, sanitizeRoleTokens } from './role-tokens.js';
import type { RoleTokenMatch, SanitizeOptions } from './role-tokens.js';

/** A control sequence found in a tool-call argument. */
export interface ToolArgumentFinding extends RoleTokenMatch {
  /** JSONPath-style location, for example `$.request` or `$.items[2]["note text"]`. */
  readonly path: string;
  /** Whether the sequence was in an object key or a string value. */
  readonly location: 'key' | 'value';
}

/** Result of {@link sanitizeToolArguments}. */
export interface SanitizedToolArguments<T> {
  /** A deep copy of the arguments with every string key and value sanitised. */
  readonly value: T;
  /** Every sequence that was neutralised, with its location. Empty when nothing changed. */
  readonly findings: readonly ToolArgumentFinding[];
}

/** Options for {@link sanitizeToolArguments}. */
export interface ToolArgumentOptions extends SanitizeOptions {
  /** Maximum nesting depth before the arguments are rejected. Defaults to 64. */
  readonly maxDepth?: number;
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function childPath(parent: string, key: string): string {
  return IDENTIFIER.test(key) ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`;
}

function isPlainObject(value: object): value is Record<string, unknown> {
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Sanitises every string (object keys included) in a JSON-compatible tool-call argument value.
 *
 * Accepts the shapes `JSON.parse` produces: plain objects, arrays, strings, numbers, booleans and
 * `null`. Anything else (class instances, functions, symbols, bigints, cycles, nesting deeper
 * than `maxDepth`) is rejected with an error rather than passed through unchecked. The input is
 * not modified.
 *
 * @example
 * ```ts
 * const call = JSON.parse(rawToolCall);
 * const { value: args, findings } = sanitizeToolArguments(call.arguments);
 * if (findings.length > 0) log.warn('control sequences in tool arguments', findings);
 * ```
 */
export function sanitizeToolArguments<T>(value: T, options: ToolArgumentOptions = {}): SanitizedToolArguments<T> {
  const findings: ToolArgumentFinding[] = [];
  const maxDepth = options.maxDepth ?? 64;
  const ancestors = new Set<object>();

  const cleanString = (text: string, path: string, location: 'key' | 'value'): string => {
    const matches = findRoleTokens(text, options);
    if (matches.length === 0) return text;
    for (const match of matches) findings.push({ ...match, path, location });
    return sanitizeRoleTokens(text, options);
  };

  const walk = (node: unknown, path: string, depth: number): unknown => {
    if (node === null || typeof node === 'number' || typeof node === 'boolean') return node;
    if (typeof node === 'string') return cleanString(node, path, 'value');
    if (typeof node !== 'object') {
      throw new TypeError(`Unsupported value of type ${typeof node} at ${path}; tool arguments must be JSON-compatible.`);
    }
    if (depth >= maxDepth) throw new RangeError(`Tool arguments are nested deeper than ${maxDepth} levels at ${path}.`);
    if (ancestors.has(node)) throw new TypeError(`Circular reference at ${path}; tool arguments must be JSON-compatible.`);
    ancestors.add(node);
    try {
      if (Array.isArray(node)) {
        return node.map((item: unknown, index) => walk(item, `${path}[${index}]`, depth + 1));
      }
      if (!isPlainObject(node)) {
        throw new TypeError(`Unsupported object at ${path}; tool arguments must be plain objects and arrays.`);
      }
      const result: Record<string, unknown> = {};
      for (const [key, child] of Object.entries(node)) {
        const keyPath = childPath(path, key);
        const cleanKey = cleanString(key, keyPath, 'key');
        if (Object.hasOwn(result, cleanKey)) {
          throw new TypeError(`Sanitising key ${JSON.stringify(key)} at ${path} collides with another key.`);
        }
        // Define rather than assign: assigning a "__proto__" key (which JSON.parse produces as an
        // own property) would replace the copy's prototype instead of copying the key.
        Object.defineProperty(result, cleanKey, {
          value: walk(child, keyPath, depth + 1),
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
      return result;
    } finally {
      ancestors.delete(node);
    }
  };

  return { value: walk(value, '$', 0) as T, findings };
}
