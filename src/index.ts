/**
 * agent-boundary-guard: structural defences against prompt injection at the boundaries between
 * users, tools and agents.
 *
 * @packageDocumentation
 */

export {
  DEFAULT_ROLE_TOKEN_FAMILIES,
  ROLE_TOKEN_FAMILIES,
  containsRoleTokens,
  findRoleTokens,
  sanitizeRoleTokens,
} from './role-tokens.js';
export type {
  EscapeStyle,
  RoleTokenFamily,
  RoleTokenMatch,
  RoleTokenOptions,
  SanitizeMode,
  SanitizeOptions,
} from './role-tokens.js';

export { sanitizeToolArguments } from './tool-arguments.js';
export type { SanitizedToolArguments, ToolArgumentFinding, ToolArgumentOptions } from './tool-arguments.js';

export { inspectHiddenCharacters, stripHiddenCharacters } from './hidden.js';
export type { HiddenCharacterOptions, HiddenCharacterReport } from './hidden.js';

export { Instruction, instruction, isInstruction, trustedInstruction } from './instruction.js';

export { QUOTE_SOURCES, buildDelegation, parseDelegationPrompt } from './delegation.js';
export type {
  Delegation,
  DelegationInput,
  FactValue,
  ParsedDelegation,
  ParsedQuote,
  QuoteSource,
  QuoteStyle,
  UntrustedQuote,
} from './delegation.js';

export {
  assertChannelContext,
  channelMetadata,
  defineChannel,
  isChannelContext,
  renderChannelClause,
} from './channel.js';
export type { ChannelContext, ChannelInit } from './channel.js';

export { createDisclosureGuard } from './disclosure.js';
export type {
  DisclosureChannel,
  DisclosureFinding,
  DisclosureGuard,
  DisclosureGuardOptions,
  DisclosureSession,
  DisclosureVerdict,
} from './disclosure.js';

export { visibleText } from './text.js';
