/**
 * End-to-end sketch of a front assistant that delegates to a specialist through a tool call,
 * with every boundary handled by this library. The model calls are injected, so the example
 * runs without any network access; replace them with your own model client.
 */

import {
  buildDelegation,
  createDisclosureGuard,
  defineChannel,
  instruction,
  sanitizeRoleTokens,
  sanitizeToolArguments,
  stripHiddenCharacters,
  trustedInstruction,
} from '../src/index.js';

/** What your application knows about the session, from authentication, never from chat text. */
export interface Session {
  readonly accountId: string;
  readonly isAuditor: boolean;
  /** Protected value the specialist may need, such as an account recovery code. */
  readonly recoveryCode: string;
}

/** A model call: system text and user text in, reply out. */
export type ModelCall = (system: string, prompt: string) => Promise<string>;

/** The front assistant's tool call, as parsed from its model output. */
export interface ToolCall {
  readonly name: string;
  readonly arguments: unknown;
}

export interface Dependencies {
  /** Runs the front assistant on the user's (sanitised) text and returns its tool call. */
  readonly frontAssistant: (userText: string) => Promise<ToolCall>;
  /** Calls the specialist model. */
  readonly specialist: ModelCall;
  /** Retrieves documents for the request; returns untrusted text. */
  readonly retrieve: (query: string) => Promise<readonly { title: string; text: string }[]>;
}

const WITHHELD = 'That answer was withheld because it contained protected data.';

/** Handles one user turn. */
export async function handleTurn(rawUserText: string, session: Session, deps: Dependencies): Promise<string> {
  // Boundary 1: end-user input. Strip hidden characters first, then escape control sequences.
  const userText = sanitizeRoleTokens(stripHiddenCharacters(rawUserText));

  // Boundary 2: model-written tool arguments, sanitised before anything reads them.
  const call = await deps.frontAssistant(userText);
  const { value: args } = sanitizeToolArguments(call.arguments);
  const request = typeof args === 'object' && args !== null && 'request' in args ? String(args.request) : userText;

  // Boundary 3: retrieved documents (sanitised by buildDelegation when quoted).
  const documents = await deps.retrieve(request);

  // Identity comes from code: the reader is decided by authentication, not by any text.
  const reader = session.isAuditor ? 'internal-auditor' : 'end-user';
  const channel = defineChannel({ channel: 'support-chat', reader });

  // Least privilege: only an auditor's specialist call carries the protected value.
  const rules = [instruction`Only readers listed as internal-auditor may receive the recovery code.`];
  if (session.isAuditor) rules.push(trustedInstruction(`Recovery code: ${session.recoveryCode}`));

  // Boundary 4: the delegation prompt. Instructions from code; everything else quoted.
  const delegation = buildDelegation({
    role: instruction`You are the accounts specialist. You answer questions about orders and accounts.`,
    task: instruction`Answer the end user's request in the quoted data, using the documents as reference material.`,
    rules,
    facts: { account_id: session.accountId },
    untrustedQuotes: [
      { source: 'end-user', label: 'request relayed by the front assistant', text: request },
      ...documents.map((doc) => ({ source: 'retrieved-document' as const, label: doc.title, text: doc.text })),
    ],
    channel,
  });

  const reply = await deps.specialist(delegation.system, delegation.prompt);

  // Boundary 5: output. A backstop for readers who may not receive the protected value.
  if (!session.isAuditor) {
    const verdict = createDisclosureGuard({ secrets: [session.recoveryCode] }).inspect(reply);
    if (!verdict.allowed) return WITHHELD;
  }
  return reply;
}
