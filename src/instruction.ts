/**
 * A type for instruction text that comes from the application's source code.
 *
 * Sub-agent prompts mix instructions (what to do) with data (what to do it to). Keeping the two
 * apart is easier when the type system refuses to put request data in an instruction slot.
 * `Instruction` values can only be made from a template literal without interpolations, or
 * through {@link trustedInstruction}, a deliberately named escape hatch that is easy to find in
 * code review.
 *
 * @module
 */

import { sanitizeRoleTokens } from './role-tokens.js';
import { dedent } from './text.js';

const ISSUE_KEY = Symbol('agent-boundary-guard.instruction');
let issue: (text: string) => Instruction;

/** Developer-authored instruction text. Create it with {@link instruction} or {@link trustedInstruction}. */
export class Instruction {
  readonly #text: string;

  private constructor(text: string, key: symbol) {
    if (key !== ISSUE_KEY) {
      throw new TypeError('Create instructions with instruction`...` or trustedInstruction().');
    }
    this.#text = text;
    Object.freeze(this);
  }

  static {
    issue = (text: string) => new Instruction(text, ISSUE_KEY);
  }

  /** The instruction text. */
  get text(): string {
    return this.#text;
  }

  toString(): string {
    return this.#text;
  }
}

function normalise(text: string): string {
  const cleaned = sanitizeRoleTokens(dedent(text));
  if (cleaned.trim() === '') throw new TypeError('An instruction must not be empty.');
  return cleaned;
}

/**
 * Template tag for instruction text written in source code.
 *
 * Interpolation is rejected at compile time (the parameter type is `never`) and at run time, so
 * request data cannot slip into an instruction by accident. Indentation is removed, so the
 * literal can be indented with the surrounding code.
 *
 * @example
 * ```ts
 * const task = instruction`
 *   Answer the customer's question in the quoted data, using the order record in the facts.
 * `;
 * ```
 */
export function instruction(strings: TemplateStringsArray, ...values: never[]): Instruction {
  if (values.length > 0) {
    throw new TypeError(
      'instruction`...` does not accept interpolated values. Put request data in untrustedQuotes or facts.',
    );
  }
  const raw: unknown = (strings as { readonly raw?: unknown }).raw;
  if (!Array.isArray(raw) || strings.length !== 1) {
    throw new TypeError('instruction must be used as a template tag: instruction`...`.');
  }
  return issue(normalise(strings[0] ?? ''));
}

/**
 * Wraps instruction text that is assembled at run time from developer-controlled sources, such
 * as a configuration file shipped with the application.
 *
 * Never pass anything derived from a request, a document, a tool result or another agent's
 * output. Every call site is a review point.
 */
export function trustedInstruction(text: string): Instruction {
  const value: unknown = text;
  if (typeof value !== 'string') throw new TypeError('trustedInstruction expects a string.');
  return issue(normalise(value));
}

/** Runtime check for {@link Instruction} values. */
export function isInstruction(value: unknown): value is Instruction {
  return value instanceof Instruction;
}
