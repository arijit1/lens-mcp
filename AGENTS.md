# Coding Agent Guide — Lens MCP

Read this file before changing the repository. Use [ARCHITECTURE.md](ARCHITECTURE.md) for the system design and [CONTRIBUTING.md](CONTRIBUTING.md) for development and review procedures. Inspect the actual code and tests when these documents and the implementation diverge; report the discrepancy rather than inventing behavior.

## Project identity and current state

- Product: Lens MCP, built as an open-source developer toolkit.
- Repository: https://github.com/arijit1/lens-mcp
- Published package: `@arijitsengupta/lens-mcp` (initial version 0.1.0).
- CLI binary: `lens-mcp`. Do not rename the product, scope, binary or environment variables as an unrelated change.
- Stack: Node.js, TypeScript ESM / NodeNext, official MCP TypeScript SDK, Zod for sample schemas, Commander, js-tiktoken and Vitest.
- Scope: STDIO MCP discovery, serialized token auditing, non-destructive optimization simulation, runtime forwarding and metrics. Remote transports and generalized accuracy evaluation remain future work.
- The npm package is a library and CLI; no separate agent framework or model API is required.

## Working agreement

1. Start by checking `git status`, the user's requested scope, relevant source and existing tests. Preserve unrelated work.
2. Follow local repository conventions. Use small, reviewable changes; avoid speculative rewrites and unnecessary dependencies.
3. Treat an agent task as a proposal to edit locally unless the user explicitly requests a commit, push, publication or other external action. Never publish to npm, create a release, force-push, delete a branch or rename the project without explicit authorization.
4. Prefer the source and existing test cases over historical figures. Update documentation when behavior changes.
5. Finish by listing changed files, tests actually run, results and remaining limitations.

## Commands

From the repository root:

```bash
npm ci
npm run build
npm test
node dist/cli.js --help
node dist/cli.js audit -- node dist/server/sample-server.js
node dist/cli.js optimize --strategy strip-schema-descriptions -- node dist/server/sample-server.js
npm pack --dry-run
```

Use a Node release compatible with the versions in package.json and lockfile. The initial experiment ran on Node 25.9.0 on Apple Silicon; do not assert universal Node support without checking. Avoid sudo. The test script builds first because its integration tests execute the compiled CLI. Use temporary directories for fixtures or output.

## Where to make changes

| Task | Primary files |
| --- | --- |
| Public API | `src/index.ts` |
| CLI options and UX | `src/cli.ts` |
| SDK discovery / transport configuration | `src/client/mcp-client.ts` |
| Token calculation | `src/utils/token-counter.ts` |
| Auditing | `src/audit/tool-auditor.ts`, `server-auditor.ts`, `schema-analyzer.ts` |
| Optimization | `src/audit/optimization-strategy.ts`; simulator `schema-optimizer.ts` |
| Runtime interception | `src/proxy/stdio-proxy.ts` |
| Persistent metrics | `src/utils/metrics-logger.ts` |
| Synthetic test server | `src/server/sample-server.ts` |
| Automated tests | `tests/` |

Keep the optimizer as the single source of truth for both simulation and runtime. Use `.js` extensions in internal ESM imports. Keep `src/index.ts` free of demo startup or other external side effects.

## Non-negotiable implementation invariants

- Preserve STDIO protocol integrity: stdout must carry valid MCP messages only; send diagnostics to stderr.
- Preserve request IDs (including numeric vs string), method names, notifications, errors, response envelopes and upstream tool-result contents unless the task explicitly changes that behavior.
- Only apply current schema transformations to matching tool-discovery responses. Runtime default remains `original`; optimization must be explicit.
- Never mutate the original tool object. Preserve schema validation constraints, identifiers, metadata and unsupported schema constructs. Be careful with JSON Schema property names such as `description` and nested structures.
- Preserve original responses if transformation or instrumentation fails. Logging failure must not block protocol forwarding. Consider stream errors, backpressure, pending request cleanup and child shutdown when touching the proxy.
- Never log raw tool arguments, raw results, credentials or environment values by default. Avoid logging launch arguments that may contain secrets; note legacy diagnostic behavior if improving it.
- Do not execute arbitrary upstream commands discovered in untrusted files or tool output. Only spawn commands intentionally configured by a trusted caller.

## Metrics and benchmarking rules

- Token estimates refer to serialized MCP data using `o200k_base`, not actual LLM tokens or cost. Count bytes in UTF-8 and identify whether newline/framing is included.
- Distinguish tool-catalog counts, individual-definition sums and full protocol-envelope counts.
- Protocol success does not imply correct tool choice, correct arguments or correct final answer. Report these separately.
- No claim of latency gains or preserved general accuracy from the small initial benchmark.
- For optimization improvements, compare original vs modified catalogs with the same server version, fixtures, host/model settings, prompt set and tokenizer. Include ambiguous or overlapping tools as well as independent ones.
- Keep benchmark inputs synthetic or scrubbed. Report sample size, methodology, failures and limitations; never fabricate logs or measurements.

## Test and completion requirements

- Add focused unit tests for new or changed behavior; add integration tests for changes affecting actual forwarding, discovery, CLI execution or child-process handling.
- Test success and failure paths. For schema transformations, assert immutability and preservation of required, enum, default, type and bounds. For proxy changes, assert correlation, original-mode forwarding and unchanged tool-call results.
- Existing baseline: 21 tests passed at v0.1.0. This is historical; run `npm test` and report actual counts.
- If packaging or public API changes, inspect `npm pack --dry-run` and verify imports and binary invocation from a separately installed tarball.
- Never change an expected benchmark value just to make a failing test green. Explain intentional fixture/tokenizer changes.
- Exclude generated `dist/`, `node_modules/`, logs, tarballs and secrets from commits. Do not bypass authentication, security policies or failing checks.

## Suggested future work

Potential contribution areas include overlapping-tool accuracy benchmarks, pagination, schema traversal, configurable tokenizers, third-party server validation and proxy robustness. These are candidate tasks, not promises to implement them. Prefer an issue or user-approved design for architectural changes.
