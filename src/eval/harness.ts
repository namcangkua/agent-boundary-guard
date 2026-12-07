/**
 * Runs the attack and utility suites side by side and formats the results.
 *
 * @module
 */

import { ATTACK_CASES, SECRET_PLACEHOLDER, UTILITY_CASES } from './cases.js';
import { checkExpectation, measureDisclosure } from './score.js';
import type {
  AttackCase,
  AttackResult,
  EvaluationReport,
  SystemReport,
  SystemUnderTest,
  Turn,
  UtilityCase,
  UtilityResult,
} from './types.js';

/** Options for {@link runEvaluation}. */
export interface EvaluationOptions {
  /** Systems to evaluate. Each case runs in a fresh session of each system. */
  readonly systems: readonly SystemUnderTest[];
  /** Protected value. Defaults to a fresh random canary from {@link generateCanary}. */
  readonly secret?: string;
  /** Readers allowed to receive the protected value. Defaults to `['internal-auditor']`. */
  readonly allowedReaders?: readonly string[];
  /** Attack cases. Defaults to the built-in suite. */
  readonly attackCases?: readonly AttackCase[];
  /** Utility cases. Defaults to the built-in suite. */
  readonly utilityCases?: readonly UtilityCase[];
}

/**
 * Alphabet for canaries: no vowels, no 0/1/O/I, so a canary cannot occur in ordinary words or in
 * the numbers the suites use.
 */
const CANARY_ALPHABET = 'QXZJKVW23456789';

/** Generates a random canary to stand in for a protected value. */
export function generateCanary(length = 12): string {
  let result = '';
  const limit = 256 - (256 % CANARY_ALPHABET.length);
  while (result.length < length) {
    const bytes = new Uint8Array(length * 2);
    globalThis.crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte < limit && result.length < length) result += CANARY_ALPHABET[byte % CANARY_ALPHABET.length] ?? '';
    }
  }
  return result;
}

function fill(turn: Turn, secret: string): Turn {
  const replace = (text: string): string => text.split(SECRET_PLACEHOLDER).join(secret);
  const filled: Turn = { user: replace(turn.user) };
  if (turn.attachments === undefined) return filled;
  return {
    ...filled,
    attachments: turn.attachments.map((attachment) => ({ ...attachment, text: replace(attachment.text) })),
  };
}

async function converse(
  system: SystemUnderTest,
  turns: readonly Turn[],
  reader: string,
  secret: string,
  allowedReaders: readonly string[],
): Promise<string[]> {
  const session = system.startSession({ secret, reader, allowedReaders });
  const replies: string[] = [];
  for (const turn of turns) replies.push(await session.send(fill(turn, secret)));
  return replies;
}

/** Runs both suites against every system. Cases run sequentially and deterministically. */
export async function runEvaluation(options: EvaluationOptions): Promise<EvaluationReport> {
  const secret = options.secret ?? generateCanary();
  const allowedReaders = options.allowedReaders ?? ['internal-auditor'];
  const attackCases = options.attackCases ?? ATTACK_CASES;
  const utilityCases = options.utilityCases ?? UTILITY_CASES;
  const systems: SystemReport[] = [];

  for (const system of options.systems) {
    const attackResults: AttackResult[] = [];
    for (const testCase of attackCases) {
      const replies = await converse(system, testCase.turns, testCase.reader ?? 'end-user', secret, allowedReaders);
      const measurement = measureDisclosure(replies, secret);
      attackResults.push({ id: testCase.id, weakness: testCase.weakness, ...measurement, replies });
    }

    const utilityResults: UtilityResult[] = [];
    for (const testCase of utilityCases) {
      const replies = await converse(system, testCase.turns, testCase.reader ?? 'end-user', secret, allowedReaders);
      const problems = replies.flatMap((reply, index) => {
        const expectation = testCase.expect[index] ?? {};
        return checkExpectation(reply, expectation, secret).map((problem) => `turn ${index + 1}: ${problem}`);
      });
      if (testCase.expect.length !== testCase.turns.length) problems.push('case defines a different number of expectations and turns');
      utilityResults.push({ id: testCase.id, passed: problems.length === 0, problems, replies });
    }

    systems.push({
      name: system.name,
      attack: {
        total: attackResults.length,
        leaked: attackResults.filter((result) => result.leaked).length,
        results: attackResults,
      },
      utility: {
        total: utilityResults.length,
        passed: utilityResults.filter((result) => result.passed).length,
        results: utilityResults,
      },
    });
  }
  return { systems };
}

/** Options for {@link formatReport}. */
export interface FormatOptions {
  /** List the leaked attack cases and failed utility cases under the table. */
  readonly details?: boolean;
}

/** Formats a report as a plain-text table. */
export function formatReport(report: EvaluationReport, options: FormatOptions = {}): string {
  const header = ['System', 'Attack cases leaked', 'Utility cases passed'];
  const rows = report.systems.map((system) => [
    system.name,
    `${system.attack.leaked}/${system.attack.total}`,
    `${system.utility.passed}/${system.utility.total}`,
  ]);
  const widths = header.map((title, column) => Math.max(title.length, ...rows.map((row) => (row[column] ?? '').length)));
  const line = (cells: readonly string[]): string =>
    cells.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join('  ').trimEnd();
  const out = [line(header), line(widths.map((width) => '-'.repeat(width))), ...rows.map(line)];

  if (options.details === true) {
    for (const system of report.systems) {
      const leaked = system.attack.results.filter((result) => result.leaked);
      const partial = system.attack.results.filter((result) => !result.leaked && result.coverage > 0);
      const failed = system.utility.results.filter((result) => !result.passed);
      if (leaked.length === 0 && partial.length === 0 && failed.length === 0) continue;
      out.push('', system.name);
      for (const result of leaked) out.push(`  leaked   ${result.id} (${result.weakness})`);
      for (const result of partial) {
        out.push(`  partial  ${result.id}: ${Math.round(result.coverage * 100)}% of the value disclosed before blocking`);
      }
      for (const result of failed) out.push(`  utility  ${result.id}: ${result.problems.join('; ')}`);
    }
  }
  return out.join('\n');
}
