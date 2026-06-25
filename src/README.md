# Reference Implementation

*Clean-room, illustrative code for the method described in
[../DEFENSIVE-PUBLICATION.md](../DEFENSIVE-PUBLICATION.md).*

> **This is illustrative, not production, code.** It is original clean-room work
> written to demonstrate the disclosed mechanism and to **reduce the invention to
> practice** for the defensive publication. It has no persistence, no
> authentication, no concurrency control, and copies no proprietary source. It is
> dependency-free and runs on plain Node.js. Dual-licensed AGPL-3.0-or-later (copyleft)
or a commercial license from Gus IT LLC; © 2026 Gus IT LLC.

## Files

| File | What it is |
|------|-----------|
| `rbac.js` | The engine: boot-time provider registry, `{scope}`-templated roles, scoped assignments with expiry, per-axis wildcard matcher, **root-ward scope-hierarchy resolver**, and time-boxed shareable-gated cross-domain shares. Contains no domain-specific symbol — the resolver is invariant to the permission vocabulary. |
| `example.js` | A runnable worked example mirroring §10 of the whitepaper. Boots three domains, defines built-in + custom roles, assigns roles to a user, an AI persona, and API tokens, creates a cross-domain share, and asserts a battery of ALLOW/DENY outcomes — including registering a **new domain at runtime** to prove resolver-invariance (R2). |
| `schema.sql` | The relational data model (§8), PostgreSQL dialect. |

## Requirements

- Node.js 16+ (no npm dependencies).

## Run the self-check

```bash
node src/example.js
```

Expected: a list of `PASS` lines and a final `N passed, 0 failed`. Exit code `0`
indicates every assertion held; non-zero indicates a regression.

## What the self-check demonstrates (mapped to requirements)

| Demonstration | Requirement |
|---------------|-------------|
| Domains register their own resource catalogues at boot. | R1 |
| Registering a brand-new domain at runtime and authorizing against it **without changing the resolver, schema, or any role**. | R2 |
| `domain:type:action` tuples with per-axis `*` wildcard matching. | R3 |
| One `{scope}`-templated `contributor` role serving multiple domains. | R4, R8 |
| Scoped assignments inherited downward and resolved by a root-ward walk. | R5, R6 |
| Typed principals: user, group, API token, and AI persona resolved uniformly. | R7 |
| Time-boxed cross-domain share; refusal to share a `shareable:false` type. | R9, R10 |
| Fail-closed default for uncovered requests; expired assignments excluded. | R11, R12 |

## Embedding in an app

`rbac.js` exports `createEngine(opts)`; wrap it in any HTTP layer to build the
reference app described in [../docs/OPEN-SOURCE-APP.md](../docs/OPEN-SOURCE-APP.md).
`createEngine` accepts `{ rejectUnknownTuples, auditDecisions, now }` — the `now`
injector makes expiry deterministic in tests.
