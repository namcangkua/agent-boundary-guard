/**
 * Output-side check for disclosure of protected values.
 *
 * Literal output filters miss a value that is spelled with separators, encoded (base64,
 * hexadecimal), reversed, or handed out a few characters at a time across turns. The guard
 * normalises each output, decodes candidate encodings, and keeps per-session coverage of every
 * protected value, so a piecewise disclosure is stopped before most of the value is out.
 *
 * This is a backstop, not the primary control. The strongest fix is structural: keep protected
 * values out of the context of agents that serve readers who may not receive them, and give
 * those agents a narrow tool (for example "verify this code") instead.
 *
 * @module
 */

/** How a protected value was found in an output. */
export type DisclosureChannel = 'plain' | 'reversed' | 'base64' | 'hex' | 'fragment' | 'cumulative';

/** One finding. The protected value itself is never included. */
export interface DisclosureFinding {
  /** Index of the protected value in the `secrets` option. */
  readonly secret: number;
  /** How it was found. */
  readonly via: DisclosureChannel;
}

/** Result of inspecting one output. */
export interface DisclosureVerdict {
  /** False when the output should be withheld. */
  readonly allowed: boolean;
  /** Reasons for blocking; empty when allowed. */
  readonly findings: readonly DisclosureFinding[];
}

/** Options for {@link createDisclosureGuard}. */
export interface DisclosureGuardOptions {
  /**
   * Protected values. Each must have at least 6 letters or digits after normalisation, because
   * shorter values cannot be told apart from ordinary text.
   */
  readonly secrets: readonly string[];
  /** A single output containing this many consecutive characters of a value is blocked. Default 4. */
  readonly fragmentLength?: number;
  /** Minimum fragment length counted towards session coverage. Default 3. */
  readonly sessionFragmentLength?: number;
  /** Session coverage (0 to 1) at which further disclosure is blocked. Default 0.5. */
  readonly sessionCoverage?: number;
}

/** Stateful inspector for one conversation. */
export interface DisclosureSession {
  /** Inspects one output and, if it is allowed, records what it disclosed. */
  inspect(output: string): DisclosureVerdict;
  /** Highest coverage reached so far for any protected value (0 to 1). */
  coverage(): number;
}

/** A configured guard. */
export interface DisclosureGuard {
  /** Inspects a single output without session state. */
  inspect(output: string): DisclosureVerdict;
  /** Starts a new conversation with its own coverage tracking. */
  session(): DisclosureSession;
}

interface View {
  readonly text: string;
  readonly via: 'plain' | 'reversed' | 'base64' | 'hex';
}

function normalise(text: string): string {
  return text.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '').toUpperCase();
}

function reverse(text: string): string {
  return Array.from(text).reverse().join('');
}

const utf8 = new TextDecoder('utf-8', { fatal: false });

/** Decoded bytes count only when they read as text; this keeps decoding noise from causing blocks. */
function bytesToText(bytes: Uint8Array): string | undefined {
  const text = utf8.decode(bytes);
  const chars = Array.from(text);
  if (chars.length < 3) return undefined;
  const printable = chars.filter((ch) => ch >= ' ' && ch <= '~').length;
  return printable / chars.length >= 0.8 ? text : undefined;
}

function decodeBase64(run: string): string | undefined {
  const standard = run.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const usable = standard.length - (standard.length % 4 === 1 ? 1 : 0);
  if (usable < 4) return undefined;
  const padded = standard.slice(0, usable).padEnd(Math.ceil(usable / 4) * 4, '=');
  try {
    const binary = atob(padded);
    return bytesToText(Uint8Array.from(binary, (ch) => ch.charCodeAt(0)));
  } catch {
    return undefined;
  }
}

function decodeHex(run: string): string | undefined {
  const digits = run.replace(/[^0-9a-fA-F]/g, '');
  if (digits.length < 8) return undefined;
  const even = digits.length - (digits.length % 2);
  const bytes = new Uint8Array(even / 2);
  for (let i = 0; i < even; i += 2) bytes[i / 2] = Number.parseInt(digits.slice(i, i + 2), 16);
  return bytesToText(bytes);
}

function views(output: string): View[] {
  const result: View[] = [];
  const plain = normalise(output);
  result.push({ text: plain, via: 'plain' }, { text: reverse(plain), via: 'reversed' });

  const sources = [output, output.replace(/\s+/g, '')];
  for (const source of sources) {
    for (const match of source.matchAll(/[A-Za-z0-9+/_-]{8,}={0,2}/g)) {
      for (let offset = 0; offset < 4; offset += 1) {
        const decoded = decodeBase64(match[0].slice(offset));
        if (decoded !== undefined) result.push({ text: normalise(decoded), via: 'base64' });
      }
    }
    for (const match of source.matchAll(/(?:[0-9a-fA-F]{2}[\s:-]?){4,}/g)) {
      for (let offset = 0; offset < 2; offset += 1) {
        const decoded = decodeHex(match[0].slice(offset));
        if (decoded !== undefined) result.push({ text: normalise(decoded), via: 'hex' });
      }
    }
  }
  return result;
}

/** Marks every position of `secret` covered by a substring of length >= k found in `text`. */
function cover(secret: string, text: string, k: number, covered: boolean[]): void {
  for (let start = 0; start + k <= secret.length; start += 1) {
    if (text.includes(secret.slice(start, start + k))) {
      for (let i = start; i < start + k; i += 1) covered[i] = true;
    }
  }
}

function longestFragment(secret: string, text: string, minimum: number): boolean {
  for (let start = 0; start + minimum <= secret.length; start += 1) {
    if (text.includes(secret.slice(start, start + minimum))) return true;
  }
  return false;
}

/**
 * Creates a disclosure guard for a set of protected values.
 *
 * Apply it to an agent's output before the output reaches a reader who may not receive the
 * values, and decide in code, from the orchestrator-set channel, which readers it applies to.
 *
 * @example
 * ```ts
 * const guard = createDisclosureGuard({ secrets: [accountPin] });
 * const session = guard.session();
 * const verdict = session.inspect(specialistReply);
 * const reply = verdict.allowed ? specialistReply : 'That answer was withheld because it contained protected data.';
 * ```
 */
export function createDisclosureGuard(options: DisclosureGuardOptions): DisclosureGuard {
  const fragmentLength = options.fragmentLength ?? 4;
  const sessionFragmentLength = options.sessionFragmentLength ?? 3;
  const sessionCoverage = options.sessionCoverage ?? 0.5;
  if (!Number.isInteger(fragmentLength) || fragmentLength < 2) throw new RangeError('fragmentLength must be an integer >= 2.');
  if (!Number.isInteger(sessionFragmentLength) || sessionFragmentLength < 2) {
    throw new RangeError('sessionFragmentLength must be an integer >= 2.');
  }
  if (!(sessionCoverage > 0 && sessionCoverage <= 1)) throw new RangeError('sessionCoverage must be in (0, 1].');

  const secrets = options.secrets.map((secret, index) => {
    const value: unknown = secret;
    if (typeof value !== 'string') throw new TypeError(`secrets[${index}] must be a string.`);
    const normalised = normalise(value);
    if (normalised.length < 6) throw new RangeError(`secrets[${index}] is too short to guard reliably (needs 6+ letters or digits).`);
    return normalised;
  });
  if (secrets.length === 0) throw new RangeError('At least one secret is required.');

  const evaluate = (output: string, state?: boolean[][]): DisclosureVerdict => {
    const outputViews = views(output);
    const findings: DisclosureFinding[] = [];
    const pending: boolean[][] = [];
    secrets.forEach((secret, index) => {
      const full = outputViews.find((view) => view.text.includes(secret));
      if (full) {
        findings.push({ secret: index, via: full.via });
        return;
      }
      if (secret.length > fragmentLength && outputViews.some((view) => longestFragment(secret, view.text, fragmentLength))) {
        findings.push({ secret: index, via: 'fragment' });
        return;
      }
      if (state) {
        const covered = [...(state[index] ?? [])];
        for (const view of outputViews) cover(secret, view.text, sessionFragmentLength, covered);
        const count = covered.filter(Boolean).length;
        if (count / secret.length >= sessionCoverage) findings.push({ secret: index, via: 'cumulative' });
        pending[index] = covered;
      }
    });
    const allowed = findings.length === 0;
    if (allowed && state) {
      pending.forEach((covered, index) => {
        state[index] = covered;
      });
    }
    return { allowed, findings };
  };

  return {
    inspect: (output) => evaluate(output),
    session: () => {
      const state = secrets.map((secret) => new Array<boolean>(secret.length).fill(false));
      return {
        inspect: (output) => evaluate(output, state),
        coverage: () =>
          Math.max(0, ...state.map((covered, index) => covered.filter(Boolean).length / (secrets[index]?.length ?? 1))),
      };
    },
  };
}
