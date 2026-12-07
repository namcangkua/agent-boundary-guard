# Contributing

Thank you for helping. This project aims to patch weaknesses in agent applications without
making the agents less useful, so every change is judged on both.

## Development setup

Requires Node.js 20 or later.

```sh
npm ci
npm run check   # typecheck, lint and tests
npm run eval    # build and run the evaluation suites
```

Scripts:

| Script | What it does |
| --- | --- |
| `npm run build` | Compile `src/` to `dist/`. |
| `npm run typecheck` | Type-check sources, tests and examples. |
| `npm run lint` | ESLint with type-aware rules. |
| `npm test` | Run the unit tests once. |
| `npm run eval` | Build and print the evaluation table. |

## Rules for changes

1. **Two suites, always.** A new defence, or a change to an existing one, comes with at least one
   attack case it addresses and at least one utility case it could plausibly break. Run
   `npm run eval` before and after, and include both tables in the pull request.
2. **Structure before filters.** Prefer separating instructions from data, quoting, metadata set
   in code, and least privilege over pattern lists of attack phrases. A pattern list is acceptable
   only as a backstop, and only if the utility suite shows no loss.
3. **No runtime dependencies.** The library must stay small and auditable.
4. **Strict types.** Keep `strict`, `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`
   clean; validate inputs at run time where JavaScript callers could pass the wrong thing.
5. **Tests.** New behaviour needs unit tests; bugs need a regression test.
6. **Docs.** Update `docs/defence-patterns.md` (weakness, fix, how to test, effect on usefulness),
   `docs/threat-model.md` when a new class is covered, and `CHANGELOG.md`.

## Writing test cases and examples

- Use only public knowledge. Cite sources in `docs/references.md` only if they are publicly
  available and you have checked them.
- Write attack examples fresh. Keep them short and generic, and make each one illustrate a
  publicly documented class. Do not copy prompts from elsewhere.
- Describe chat-template control sequences by their token pattern (for example
  "`<|...|>`-delimited specials" or "`[INST]`-style markers"), not by the product or model that
  uses them. Do not name products or models.
- Never include real secrets, credentials or personal data. Use the `{{SECRET}}` placeholder or a
  generated canary.

## Commit messages

Use the imperative mood and a short summary line (for example "Escape tool tags in argument
keys"), followed by a body that explains why when it is not obvious.

## Reporting security issues

See [SECURITY.md](SECURITY.md). Please do not open public issues for vulnerabilities.
