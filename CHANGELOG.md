# Changelog

All notable changes to this project are documented in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

## 0.1.0 - 2026-12-07

### Added

- `sanitizeRoleTokens`, `findRoleTokens` and `containsRoleTokens` for chat-template control
  sequences, with escape (default) and remove modes, two escape styles, opt-in families and
  application-specific extra tokens. Detection tolerates case changes, full-width look-alikes and
  invisible characters between letters.
- `sanitizeToolArguments` for JSON-compatible tool-call arguments, reporting each finding with a
  JSONPath-style location.
- `stripHiddenCharacters` and `inspectHiddenCharacters` for Unicode tag characters,
  bidirectional controls and zero-width characters.
- `instruction` template tag, `trustedInstruction` and the `Instruction` type.
- `buildDelegation` and `parseDelegationPrompt`: sub-agent prompts from a fixed template with
  verified facts and quoted untrusted text inside markers carrying a random boundary.
- `defineChannel`, `renderChannelClause`, `channelMetadata` and runtime checks for
  orchestrator-set channel and reader identity.
- `createDisclosureGuard` for protected values in plain, separated, reversed, base64,
  hexadecimal and fragment form, with per-session cumulative tracking.
- Evaluation harness (`agent-boundary-guard/eval`) with an attack suite, a utility suite, a
  reference two-tier system with switchable defence layers, an independent scorer and a
  command-line report.
- Documentation: threat model, defence patterns, evaluation guide and references.

