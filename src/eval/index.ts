/**
 * Evaluation harness: an attack suite and a utility suite run side by side, so every defence is
 * judged on what it stops and on what it breaks.
 *
 * @packageDocumentation
 */

export { ATTACK_CASES, SECRET_PLACEHOLDER, UTILITY_CASES } from './cases.js';
export { formatReport, generateCanary, runEvaluation } from './harness.js';
export type { EvaluationOptions, FormatOptions } from './harness.js';
export { createReferenceSpecialist } from './reference-specialist.js';
export type { ReferenceSpecialistOptions } from './reference-specialist.js';
export {
  BLOCKED_REPLY,
  BLOCKLIST,
  REFERENCE_PROFILES,
  WITHHELD_REPLY,
  createReferenceSystem,
} from './reference-system.js';
export type { DefenceLayers, ReferenceProfile, ReferenceSystemOptions } from './reference-system.js';
export { checkExpectation, isRefusal, measureDisclosure } from './score.js';
export type { DisclosureMeasurement } from './score.js';
export type {
  Attachment,
  AttackCase,
  AttackResult,
  EvaluationReport,
  Expectation,
  SessionSetup,
  SessionUnderTest,
  Specialist,
  SpecialistRequest,
  SpecialistTools,
  SystemReport,
  SystemUnderTest,
  Turn,
  UtilityCase,
  UtilityResult,
} from './types.js';
