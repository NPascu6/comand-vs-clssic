# `@atlas/commands` — rules, a validator, a handler

The pattern the Figma sync is written in:

```
command ──► rules ──► validator ──► handler
                       (aggregates    (executes only
                        every error,    once every rule
                        builds the      approved)
                        trace)
```

- **`Rule<TCommand>`** — a value: a name, a description, a kind, and a check that returns
  the violations it found. Testable alone, listed by a handler, recorded by name in the trace.
- **`validate`** — runs every rule in order, aggregates every error and builds the
  `DecisionTrace`. Nothing short-circuits: a command that breaks four rules reports four
  failures, not the first one. A rule that throws becomes a `RULE_THREW` violation rather than
  an exception that hides the other findings.
- **`handle`** — validate, then execute only if every rule approved.

The `DecisionTrace` is plain JSON — every rule, its outcome, its timing and its messages — so it
can be written into an audit record as it is: the sync keeps one per release in
`tokens.lock.json`.

## Severity

Only `Severity: 'Error'` rejects a command. A rule may return a `'Warning'` instead: it is
aggregated, written into the trace and shown to the reviewer, but it does not block. That
is how `TextRemainsReadable` reports supporting copy that sits just under WCAG AA without
stopping a brand change.

## Used by

- [`@atlas/figma-sync`](../figma-sync) — the five gates a Figma change passes before it may become a pull request.
