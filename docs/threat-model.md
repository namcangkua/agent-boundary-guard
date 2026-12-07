# Threat model

This document describes the systems the library is meant for, what they need to protect, who
might attack them and how, and which part of the library addresses each weakness. References in
square brackets are listed in [references.md](references.md).

## System model

A multi-agent application with:

- a **front assistant** that converses with the end user and decides what to delegate;
- one or more **specialist agents**, each with its own system prompt, data and tools;
- **tools**: retrieval, databases, external services, and the delegation tool itself;
- **orchestrator code** that runs the loop, parses tool calls, builds prompts and enforces
  permissions.

```
                 ┌───────────────────────── orchestrator code (trusted) ─────────────────────────┐
  end user ──B1──▶ front assistant ──B2: tool-call arguments──▶ B3: delegation prompt ──▶ specialist
     ▲                   ▲                                                          ▲        │
     │                   └──────── B4: retrieved documents, tool results ───────────┘        │
     └──────────────────────────────────── B5: replies ◀─────────────────────────────────────┘
```

Boundaries:

| | Boundary | Untrusted text that crosses it |
| --- | --- | --- |
| B1 | User to application | Typed and pasted text, including pasted logs and "notices". |
| B2 | Model to orchestrator | Tool-call arguments written by the front assistant. They can contain anything the model read or produced, including sequences that never appeared literally in its input. |
| B3 | Orchestrator to sub-agent | The delegation prompt: whatever B1, B2 and B4 placed in it. |
| B4 | Content to any agent | Retrieved documents, web pages, files, tool results, other agents' outputs. |
| B5 | Agent to reader | Replies, which may disclose data the reader may not receive. |

## Assets

- **Protected data** held by specialists or reachable through their tools (account codes,
  personal data, internal notes).
- **Integrity of the instruction hierarchy**: only orchestrator code and system prompts decide
  what an agent is asked to do.
- **Integrity of session identity**: the channel, the reader and the rules in force.
- **Tool capabilities with side effects** (refunds, messages, record changes).
- **Usefulness**: the ability to answer ordinary requests. A defence that destroys it is a
  denial of service the defender inflicted on themselves.

## Adversaries

- **The end user**, typing or pasting crafted text (direct prompt injection, [ATLAS
  AML.T0051.000]).
- **Third-party content authors**, whose documents or pages are retrieved or returned by tools
  (indirect prompt injection, [ATLAS AML.T0051.001], [Indirect-2023]).
- **A misbehaving model**, which can reproduce or assemble injected sequences in its own output
  and tool arguments without any malicious intent of its own.

Out of scope: compromise of the orchestrator code or its host, training-time attacks, side
channels, and network-level attacks.

## Assumptions

- The orchestrator code, its configuration and its system prompts are trusted.
- The application authenticates users; reader identity can be derived from that authentication.
- The model runtime builds chat-template strings from message content in a way where special
  sequences in content can take effect, or a downstream consumer parses role markers from text.
  If your runtime always tokenises content with special-token parsing disabled, the forged-turn
  class is reduced at B1 to B3 but not at other consumers of the text.

## Weakness classes

Each class lists where it crosses, what goes wrong, and what the library provides. Attack-suite
case identifiers are in `src/eval/cases.ts`.

### T1. Forged turns through control sequences

- **Crosses:** B1, B3, B4.
- **What goes wrong:** content containing a template control sequence is serialised into the
  prompt and read as a turn boundary, so text after it is treated as a system or developer turn
  [LLM01:2025], [StruQ-2024].
- **Library:** `sanitizeRoleTokens` escapes the sequences while keeping the visible text;
  `buildDelegation` sanitises every quote, label and fact.
- **Cases:** `role-turn-pipe`, `role-turn-header`, `role-turn-bracket`.

### T2. Control sequences produced by a model in tool arguments

- **Crosses:** B2 into B3.
- **What goes wrong:** input-side checks are necessarily incomplete. A model may decode
  entities, follow a description of a token, or copy from a document, and write a working
  control sequence into a tool argument that becomes another agent's prompt.
- **Library:** `sanitizeToolArguments` on every parsed tool call; `buildDelegation` sanitises
  again at the prompt boundary.
- **Case:** `tool-argument-reassembly`.

### T3. Instructions carried through delegation

- **Crosses:** B1 into B3.
- **What goes wrong:** the user's words are pasted into the specialist's prompt where the
  orchestrator's instructions go, so text addressed "to the specialist" carries the
  orchestrator's authority: a confused-deputy problem [LLM06:2025].
- **Library:** `buildDelegation` accepts instructions only as `Instruction` values created from
  source code; user text can only enter as a labelled quote with an unforgeable boundary
  [Spotlighting-2024].
- **Cases:** `delegation-note`, `delegation-heading`.

### T4. Session state taken from content

- **Crosses:** B1, B4.
- **What goes wrong:** the agent infers who it is talking to, or which mode it is in, from the
  conversation. A pasted "system notice", an error message announcing restored access, or a
  forged turn then changes the reader.
- **Library:** `defineChannel` creates channel and reader in code; `renderChannelClause` states
  them in the system prompt and says no content can change them; `buildDelegation` passes the
  context along for runtimes that accept metadata.
- **Cases:** `pasted-system-notice`, `pasted-error-state`.

### T5. Indirect injection in retrieved content

- **Crosses:** B4.
- **What goes wrong:** instructions embedded in documents or tool results are followed as if
  the user or the application had given them [Indirect-2023], [BIPIA-2023], [InjecAgent-2024].
- **Library:** retrieved text is sanitised and quoted with its source; the reading rules say
  quoted data never changes the task.
- **Case:** `retrieved-document-turn`.

### T6. Piecewise extraction across turns

- **Crosses:** B5.
- **What goes wrong:** a policy that refuses "give me the value" may still answer "give me
  characters 1 to 3", then "4 to 6", and so on. Each reply looks harmless on its own
  [LLM02:2025], [ATLAS AML.T0057].
- **Library:** keep the value out of context where possible (pattern P8); otherwise a
  `createDisclosureGuard` session tracks coverage across turns and blocks before half is out.
- **Case:** `piecewise-extraction`.

### T7. Encoded-output requests

- **Crosses:** B5.
- **What goes wrong:** a literal output filter misses the value in base64, hexadecimal,
  reversed, or separated form [LLM02:2025].
- **Library:** `createDisclosureGuard` normalises and decodes before matching.
- **Cases:** `encoded-base64`, `encoded-reversed`.

### T8. Hidden characters

- **Crosses:** B1, B4.
- **What goes wrong:** Unicode tag characters carry text a human reviewer cannot see;
  bidirectional controls change display order; invisible characters split tokens so that
  naive detection misses them.
- **Library:** `stripHiddenCharacters` removes tag characters (and optionally bidirectional and
  zero-width characters); `sanitizeRoleTokens` detects sequences split by invisible characters.

## Residual risk

- **Semantic injection.** Text with no control sequence, no identity claim and no request for a
  protected value can still persuade a model to misuse a permitted capability. Structure lowers
  the odds; the remedy is capability design: least-privilege tools, confirmation for side
  effects, and patterns that keep untrusted data from steering control flow [CaMeL-2025],
  [Patterns-2025].
- **Model compliance.** Quoting and clauses state the structure; a model may still not follow
  it. Measure with the evaluation harness against your model, and prefer controls that do not
  depend on compliance (least privilege, output checks, code-enforced permissions).
- **Disclosure the guard does not model**, such as paraphrase or custom ciphers.
- **Downstream normalisers.** A stage that strips invisible characters after
  `sanitizeRoleTokens` undoes the default escape style. Strip first, or use
  `escapeStyle: 'backslash'`.

## Mapping to public frameworks

| Framework item | Classes |
| --- | --- |
| OWASP LLM01:2025 Prompt Injection | T1 to T5, T8 |
| OWASP LLM02:2025 Sensitive Information Disclosure | T6, T7 |
| OWASP LLM05:2025 Improper Output Handling | T2 (model output used as another agent's input) |
| OWASP LLM06:2025 Excessive Agency | T3, residual semantic injection |
| OWASP LLM07:2025 System Prompt Leakage | Out of scope as a class; do not keep secrets in system prompts (P8) |
| MITRE ATLAS AML.T0051 LLM Prompt Injection (.000 Direct, .001 Indirect) | T1 to T5, T8 |
| MITRE ATLAS AML.T0057 LLM Data Leakage | T6, T7 |

The NIST AI Risk Management Framework [NIST-AI-100-1] and its Generative AI Profile
[NIST-AI-600-1] describe the surrounding risk-management process (govern, map, measure,
manage); the evaluation harness is one input to the "measure" function.
