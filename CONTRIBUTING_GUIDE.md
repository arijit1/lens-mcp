# Contributing to Lens MCP

Thanks for your interest in Lens MCP! Contributions are welcome from MCP server developers, agent engineers, researchers and anyone interested in protocol efficiency, context engineering or observability.

Lens MCP is an experimental open-source toolkit. We welcome small fixes, new tests, reproducible benchmarks, documentation improvements and carefully scoped feature proposals.

## Before starting

- Read [README.md](README.md) for the project overview, [ARCHITECTURE.md](ARCHITECTURE.md) for the technical design and [AGENTS.md](AGENTS.md) for implementation conventions.
- Search [existing issues](https://github.com/arijit1/lens-mcp/issues) before opening a duplicate.
- For large features, breaking changes, new transport support or changes to optimization semantics, open an issue describing the problem and proposed approach first.
- Small bug fixes, tests and documentation improvements can be submitted directly as pull requests.

## Local development

Fork the repository on GitHub, clone your fork and configure the upstream remote.

```bash
git clone https://github.com/YOUR_USERNAME/lens-mcp.git
cd lens-mcp
git remote add upstream https://github.com/arijit1/lens-mcp.git
npm ci
npm run build
npm test
```

Replace `YOUR_USERNAME` with your own GitHub username. Use a Node version compatible with the package's dependencies; Node 25.9.0 was used in the original development environment. Do not use sudo for local npm installs.

Create a focused branch:

```bash
git switch -c feat/short-description
```

## Run the toolkit locally

The included sample server is synthetic and requires no external API.

```bash
node dist/cli.js audit -- node dist/server/sample-server.js
node dist/cli.js audit --json -- node dist/server/sample-server.js
node dist/cli.js optimize --strategy strip-schema-descriptions -- node dist/server/sample-server.js
```

For runtime proxy testing:

```bash
node dist/cli.js proxy --strategy original --log logs/local.jsonl -- node dist/server/sample-server.js
```

A proxy process waits for an MCP host to send protocol messages. Starting it alone is a startup check, not an execution test; use the integration tests for automated communication or configure a trusted local host.

## High-value contribution ideas

| Area | Useful contribution |
| --- | --- |
| Agent accuracy | Build a repeatable benchmark of overlapping tool descriptions; measure correct tool selection, arguments and task completion before and after optimization |
| Tool discovery | Test and implement pagination and empty catalogs |
| Schema analysis | Extend traversal to nested schema constructs with tests that preserve validation behavior and relevant semantic guidance |
| Runtime reliability | Test backpressure, malformed messages, cancellation, timeouts, shutdown and failure handling |
| Tokenization | Explore configurable model-specific encodings and document what is actually measured |
| Compatibility | Test against established local STDIO servers and additional agent hosts |
| Documentation | Reproducible examples, integration guides, clear limitations and troubleshooting |

These are suggested contribution areas rather than assigned issues or a guaranteed roadmap.

## Code and test standards

- Match existing TypeScript ESM conventions and use `.js` import extensions for local modules.
- Keep the public API and default `original` strategy backward-compatible unless the change is explicitly agreed.
- Do not duplicate optimization logic: the simulator and runtime proxy use the shared engine.
- Preserve JSON-RPC semantics and keep diagnostics on stderr in proxy mode.
- Add targeted tests for every behavior change. Include error cases and test schema immutability and validation constraints when changing transformations.
- Keep changes focused. Avoid unrelated formatting, broad dependency upgrades or generated files.
- Never include API keys, credentials, local configuration, raw tool payloads, confidential data or runtime logs in commits, issues or PRs.

Before submitting, run:

```bash
npm test
npm run build
git diff --check
```

If the change affects distribution, also run:

```bash
npm pack --dry-run
```

Inspect the listed contents and test installation in a temporary project when relevant. Do not publish to npm as a contributor.

## Benchmark contribution format

Include enough information for another contributor to reproduce the experiment:

- MCP server name, version, tool catalog size and fixture or setup instructions.
- Host or agent, model/version and reasoning settings where applicable.
- Tested strategy and tokenizer encoding.
- Identical prompt set and expected tool/arguments, baseline and optimized runs.
- Serialized catalog and response token counts, payload bytes, number of trials and latency distribution if measured.
- Correct tool-selection rate, argument validity, protocol success and task-level accuracy reported separately.
- Failures, confounders, sample size and limitations.

Prefer distinct fresh agent sessions or a controlled reproducible harness. Use deliberately similar tools to test disambiguation, not just obvious categories. Report regressions even if token reduction improves. Serialized protocol token savings are not the same as actual LLM token savings or cost savings.

## Pull request workflow

Review your diff, stage only intended files, commit and push your branch to your fork.

```bash
git status
git add path/to/changed-file
git commit -m "feat: describe the change"
git push -u origin feat/short-description
```

Open a pull request targeting `arijit1/lens-mcp:main`. Describe:

1. The problem and proposed change.
2. How the implementation works and any compatibility implications.
3. Tests run and actual results.
4. Benchmark evidence, if relevant, including limitations.
5. Related issues (if any) and follow-up tasks.

Suggested commit prefixes: `feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`. These are conventions, not an enforced release automation policy.

## Reporting issues responsibly

For bugs, share versions, a minimal reproduction, expected vs actual behavior and sanitized diagnostics. For possible security vulnerabilities, avoid posting secrets or exploit details publicly; use GitHub's private vulnerability reporting if available, or request a private contact route from the maintainer without disclosing sensitive details.

## License and community

By submitting contributions for inclusion in Lens MCP, you agree that your contribution may be distributed under the project's [MIT License](LICENSE). Submit only work you have the right to contribute. Keep discussions respectful, evidence-based and constructive.

PRs may be reviewed for correctness, protocol compatibility, reproducibility, maintenance cost and security. A feature proposal is welcome even when implementation is not yet available. Thank you for helping improve Lens MCP.
