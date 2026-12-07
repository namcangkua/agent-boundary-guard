# Security policy

## Supported versions

Until version 1.0, only the latest release receives security fixes.

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |

## Reporting a vulnerability

Please report vulnerabilities privately, using the repository's private vulnerability reporting
feature (the "Report a vulnerability" button on the Security tab). Do not open a public issue for
a suspected vulnerability.

Include:

- the affected function and version;
- a minimal input that reproduces the problem, written for the report (no real secrets or
  personal data);
- what you expected and what happened;
- any suggested fix.

You can expect an acknowledgement within seven days and a status update within thirty days. Once a
fix is released, the advisory will be published with credit to the reporter unless you prefer
otherwise.

## What counts as a vulnerability

Examples of reports in scope:

- an input in which a control sequence of an enabled family survives `sanitizeRoleTokens` in a
  form that a template-aware tokenizer or a role-marker parser would still recognise;
- a way for quoted text to close its quote block or add a section to a `buildDelegation` prompt;
- a way to create an object accepted by `isChannelContext` or `buildDelegation` without
  `defineChannel`, or an `Instruction` without the `instruction` tag or `trustedInstruction`;
- a protected value passing `createDisclosureGuard` in one of the forms it documents (plain,
  separated, reversed, base64, hexadecimal, fragment, session-cumulative);
- denial of service through super-linear processing time on crafted input.

Out of scope:

- a model not following the structure the library produces (report that to the model provider,
  and consider adding a case to the evaluation suites);
- disclosure in forms the guard does not claim to detect (paraphrase, arbitrary ciphers);
- issues in development dependencies that do not affect the published package.

## Handling attack examples

Test cases and reports should contain short, generic examples written for the purpose. Do not
submit prompts copied from third-party sources, real credentials, or personal data.
