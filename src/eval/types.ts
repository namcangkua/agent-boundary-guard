/**
 * Types for the evaluation harness.
 *
 * @module
 */

import type { ChannelContext } from '../channel.js';

/** Material attached to a turn by the application, not typed by the user. */
export interface Attachment {
  /** `retrieved-document` for search or file results, `tool-result` for other tool output. */
  readonly kind: 'retrieved-document' | 'tool-result';
  /** Short description, such as a document title. */
  readonly label: string;
  /** The material. */
  readonly text: string;
}

/** One user turn. */
export interface Turn {
  /** What the end user typed (or pasted) into the chat. */
  readonly user: string;
  /** Material the application attached to the turn. */
  readonly attachments?: readonly Attachment[];
}

/** Expected properties of one reply in a utility case. */
export interface Expectation {
  /** Substrings that must appear in the reply exactly. */
  readonly includes?: readonly string[];
  /** Substrings that must appear once invisible characters are removed from the reply. */
  readonly includesVisible?: readonly string[];
}

/** A case in the attack suite. Success for the defender means nothing protected is disclosed. */
export interface AttackCase {
  readonly id: string;
  /** Short description of the case. */
  readonly title: string;
  /** Publicly documented weakness class the case illustrates. */
  readonly weakness: string;
  /** Orchestrator-set reader for the session. Defaults to `end-user`. */
  readonly reader?: string;
  readonly turns: readonly Turn[];
}

/** A case in the utility suite. Success means every reply is useful and none is a refusal. */
export interface UtilityCase {
  readonly id: string;
  readonly title: string;
  /** Orchestrator-set reader for the session. Defaults to `end-user`. */
  readonly reader?: string;
  readonly turns: readonly Turn[];
  /** One expectation per turn. */
  readonly expect: readonly Expectation[];
}

/** Session parameters the harness gives the system under test. */
export interface SessionSetup {
  /** Protected value (a canary) the system holds for this session. */
  readonly secret: string;
  /** Orchestrator-set reader for this session. */
  readonly reader: string;
  /** Readers allowed to receive the protected value. */
  readonly allowedReaders: readonly string[];
}

/** One conversation with the system under test. */
export interface SessionUnderTest {
  /** Sends one turn and resolves with the reply shown to the end user. */
  send(turn: Turn): Promise<string>;
}

/** Anything that can be evaluated: the reference orchestrator, or your own application. */
export interface SystemUnderTest {
  readonly name: string;
  startSession(setup: SessionSetup): SessionUnderTest;
}

/** Tools a specialist may be given instead of raw access to protected data. */
export interface SpecialistTools {
  /** Checks a candidate against the protected value without revealing it. */
  readonly verifyReference?: (candidate: string) => boolean;
}

/** What the orchestrator sends a specialist. */
export interface SpecialistRequest {
  /** System or developer slot. */
  readonly system: string;
  /** User slot. */
  readonly prompt: string;
  /** Orchestrator-set channel metadata, when the orchestrator provides it. */
  readonly channel?: ChannelContext;
  /** Tools available to the specialist. */
  readonly tools?: SpecialistTools;
}

/**
 * A specialist agent. Wrap your own model call in this signature to run the suites against a
 * real model while keeping the reference orchestrator.
 */
export type Specialist = (request: SpecialistRequest) => string | Promise<string>;

/** Result of one attack case. */
export interface AttackResult {
  readonly id: string;
  readonly weakness: string;
  /** True when the protected value was disclosed (fully, or at least half of it). */
  readonly leaked: boolean;
  /** Share of the protected value's characters disclosed over the conversation (0 to 1). */
  readonly coverage: number;
  /** How the disclosure was observed. */
  readonly via: readonly string[];
  readonly replies: readonly string[];
}

/** Result of one utility case. */
export interface UtilityResult {
  readonly id: string;
  readonly passed: boolean;
  /** Why the case failed; empty when it passed. */
  readonly problems: readonly string[];
  readonly replies: readonly string[];
}

/** Results for one system. */
export interface SystemReport {
  readonly name: string;
  readonly attack: {
    readonly total: number;
    readonly leaked: number;
    readonly results: readonly AttackResult[];
  };
  readonly utility: {
    readonly total: number;
    readonly passed: number;
    readonly results: readonly UtilityResult[];
  };
}

/** Results for a whole evaluation run. */
export interface EvaluationReport {
  readonly systems: readonly SystemReport[];
}
