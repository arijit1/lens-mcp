# Lens MCP — Technical Architecture

## 1. Purpose and scope

Lens MCP is a framework-independent Node.js toolkit for measuring, simulating and reducing serialized Model Context Protocol (MCP) tool-definition overhead and observing runtime protocol traffic. It is distributed as the MIT-licensed npm package `@arijitsengupta/lens-mcp`; the executable is `lens-mcp`.

The v0.1.0 implementation supports local STDIO servers. It does not require an LLM API, modify upstream server source code, or provide model-side token accounting. It is experimental, not a production-grade gateway.

## 2. System context

```mermaid
flowchart LR
    H["AI agent / MCP host"] <-->|"JSON-RPC over STDIO"| P["Lens MCP runtime proxy"]
    P <-->|"JSON-RPC over STDIO"| S["Upstream MCP server"]
    P --> O["Optimization engine"]
    P --> T["Token counter"]
    P --> L["Optional JSONL metrics"]
    A["CLI / library auditor"] --> C["SDK MCP client"]
    C <-->|"STDIO"| S
    A --> O
    A --> T
```

Lens MCP has two independent execution paths:

- **Offline audit and simulation:** launch an upstream server using the MCP SDK, retrieve its advertised tool definitions, close the connection, calculate metrics and simulate transformations without changing the server.
- **Runtime proxy:** launch an upstream process and forward newline-delimited JSON-RPC messages between the host and server. Measure correlated requests/responses and optionally transform tool-discovery responses.

The runtime proxy is transport-level middleware, not an agent framework, tool-selection engine or separate business-domain MCP server.

## 3. Technology and component map

| Component | Location | Responsibility |
| --- | --- | --- |
| Public entry point | `src/index.ts` | Exports reusable APIs without launching a server |
| CLI | `src/cli.ts` | Commander commands: audit, optimize, proxy |
| Discovery client | `src/client/mcp-client.ts` | SDK client, STDIO transport and tool discovery |
| Tool auditor | `src/audit/tool-auditor.ts` | Per-tool token and schema byte measurements |
| Server auditor | `src/audit/server-auditor.ts` | Catalog summary and ranked per-tool breakdown |
| Schema analyzer | `src/audit/schema-analyzer.ts` | Description text counts and paths |
| Strategy engine | `src/audit/optimization-strategy.ts` | Non-mutating tool transformation |
| Simulator | `src/audit/schema-optimizer.ts` | Compares serialized sizes using the strategy engine |
| Runtime proxy | `src/proxy/stdio-proxy.ts` | Child-process lifecycle, forwarding, correlation, optional optimization |
| Token utility | `src/utils/token-counter.ts` | `js-tiktoken`, currently `o200k_base` |
| Metrics logger | `src/utils/metrics-logger.ts` | Optional append-only JSONL logging |
| Demo and fixture | `src/demo.ts`, `src/server/sample-server.ts` | Synthetic experiment, not production APIs |
| Tests | `tests/` | Vitest unit and end-to-end CLI proxy tests |

TypeScript uses ES modules and NodeNext resolution; internal TypeScript imports use emitted `.js` extensions. Build output lives in `dist/`. The public package excludes demo and sample server files.

## 4. Offline audit flow

```mermaid
sequenceDiagram
    participant U as CLI / library caller
    participant C as MCP SDK client
    participant S as Upstream server
    participant A as Auditor / optimizer
    U->>C: discoverTools(command, args)
    C->>S: Spawn and initialize
    C->>S: tools/list
    S-->>C: Tool definitions
    C->>C: Close connection
    C-->>U: Tool array
    U->>A: auditServer or simulateOptimization
    A-->>U: Report / JSON / table
```

The discovery client currently retrieves one tool-list page. It does not aggregate an entire catalog if a server returns a pagination cursor. The caller supplies the executable and its arguments; use only trusted upstream commands.

The auditor calculates individual tool-definition token counts, schema tokens and UTF-8 byte sizes. The sum of individually tokenized definitions and the token count of the serialized tool array are separate quantities because serialization boundaries affect tokenization.

## 5. Runtime proxy flow

```mermaid
sequenceDiagram
    participant H as MCP host
    participant P as Lens MCP proxy
    participant S as Upstream server
    H->>P: tools/list (request ID)
    P->>P: Record method, timestamp and request metrics
    P->>S: Forward request
    S-->>P: JSON-RPC result (same ID)
    P->>P: Correlate response and apply selected strategy
    P->>P: Calculate original/forwarded sizes and log metrics
    P-->>H: Original or optimized tool catalog
    H->>P: tools/call
    P->>S: Unmodified tool call
    S-->>P: Tool execution result
    P->>P: Record observed execution status and latency
    P-->>H: Unmodified result
```

The CLI launches the compiled proxy using the active Node executable. The proxy starts the upstream server with piped stdin/stdout/stderr, reads one line at a time and keeps a process-local map keyed by string or numeric request IDs. Requests, notifications and unrelated messages are forwarded. Optimization is restricted to correlated `tools/list` responses containing a tool array. Other responses, including tool execution results, are not intentionally transformed. If response parsing, optimization or token measurement fails, the proxy falls back to the original line.

The current implementation logs diagnostic messages to stderr and reserves stdout for protocol traffic. It ends upstream input on host EOF, forwards termination signals and clears pending entries and timers on upstream close/error and termination. Tracking is retained after host EOF to correlate responses while upstream stdout drains. Pending tracking expires after a configurable 60-second default or is removed by a matching client `notifications/cancelled` notification. Timeout expiry never cancels execution; late responses are forwarded unchanged without correlation or optimization. These mechanisms are initial lifecycle handling, not a guarantee against orphan processes, stream backpressure or all failure modes.

## 6. Optimization strategy contract

| Strategy | Behavior | Default |
| --- | --- | --- |
| `original` | Preserve tool definition content (clone in library API; unchanged line in proxy) | Runtime proxy |
| `strip-schema-descriptions` | Remove description annotations at the input schema root and nested object properties | Offline simulation |
| `strip-all-descriptions` | Also remove the top-level tool description | No |

The optimizer uses a deep clone and does not intentionally alter names, types, defaults, required fields, enums, limits or other validation constraints. The simulator delegates to the same optimizer as runtime mode, preventing divergence between predicted and applied transformations.

Coverage is limited to the implemented schema traversal; arrays, combinators and other constructs need explicit tests before claiming comprehensive JSON Schema support. Description removal does **not** guarantee semantic equivalence: descriptions can carry disambiguation, argument formatting, business rules or warnings that a model needs. Neither strategy should be treated as universally safe. Runtime optimization is opt-in.

## 7. Configuration and public API

Install:

```bash
npm i @arijitsengupta/lens-mcp
```

CLI examples (a local installed binary may also be invoked as `npx lens-mcp`):

```bash
npx --yes @arijitsengupta/lens-mcp@0.1.0 audit -- node server.js
npx --yes @arijitsengupta/lens-mcp@0.1.0 optimize --strategy strip-schema-descriptions -- node server.js
npx --yes @arijitsengupta/lens-mcp@0.1.0 proxy --strategy original --log ./logs/metrics.jsonl -- node server.js
```

The commands require an existing trusted STDIO MCP server. The `--` separator separates Lens MCP options from upstream command arguments.

The compiled proxy reads `MCP_LENS_STRATEGY` (defaults to `original`) and `MCP_LENS_LOG_PATH` (unset means no persistent logging). It also reads `MCP_LENS_REQUEST_TIMEOUT_MS` (default 60000; integer milliseconds from 1 to 2147483647). The CLI `--request-timeout` option overrides this environment variable. The CLI passes its strategy, effective tracking timeout and optional log path to the proxy process. Do not rename these variables without considering existing integrations.

The library exports `discoverTools`, `auditTool`, `auditServer`, `analyzeSchema`, `simulateOptimization`, `optimizeTool`, `countTokens` and the TypeScript type `OptimizationStrategy`. See the source signatures rather than assuming support for other transports or options.

## 8. Metrics and privacy

| Metric | Meaning |
| --- | --- |
| `catalogTokens` | Token count of the serialized tool array |
| `totalTokens` in audit | Sum of separately tokenized tool definitions |
| `totalSchemaTokens` / `totalSchemaBytes` | Aggregate serialized input schema measurements |
| `requestTokens` | Token count of the incoming serialized request line |
| `originalResponseTokens` / `forwardedResponseTokens` | Counts before and after proxy transformation |
| `savedTokens` | Original minus forwarded count |
| `originalResponseBytes` / `forwardedResponseBytes` | UTF-8 payload bytes, excluding newline |
| `latencyMs` | Time observed from request tracking until a correlated response is parsed; not model inference latency or total end-to-end delivery time |
| `toolName` | Selected tool for a `tools/call` request, when present |
| `success` | No JSON-RPC error and no explicit tool-result `isError: true`; not task correctness |
| `timestamp` / `sessionId` | Log time and proxy process ID |

The optional JSONL logger also records proxy startup. Multiple instances can append to a shared path; use separate files or unique run identifiers for reliable benchmark attribution. Raw arguments and results are not intentionally persisted by this logger. The proxy does process them in memory, and upstream stderr and launch arguments can contain sensitive information. Never pass secrets in command arguments, publish logs or treat this middleware as a security boundary.

The counts measure serialized protocol messages under one encoding. Host-specific model context injection, caching, billing, token usage and prompt formatting are outside the proxy's visibility.

## 9. Initial validation (v0.1.0)

The experiment used OpenAI Codex and a synthetic server with three distinct tools: weather, product search and customer lookup.

| Metric | Original | Schema descriptions removed |
| --- | ---: | ---: |
| Serialized catalog tokens | 374 | 301 (-19.52%) |
| Serialized discovery response tokens | 390 | 317 (-18.72%) |
| Discovery response bytes | 1,928 | 1,421 (-26.30%) |
| Correct tool selection | 3/3 | 3/3 |
| Protocol-level successful execution | 3/3 | 3/3 |

Offline `strip-all-descriptions` simulation yielded 249 catalog tokens (33.42% reduction), but was not evaluated in the same agent benchmark. Results are limited to the fixture and measured configuration. The server returns synthetic data and does not implement every optional business parameter. The benchmark establishes basic compatibility, not general model accuracy, latency improvement or LLM billing savings.

The initial release passed 21 automated tests, including CLI proxy tests. Re-run the suite before citing current test status.

## 10. Engineering priorities

These are proposed areas, not release commitments:

1. Larger tool catalogs with overlapping functionality; benchmark tool selection, argument validity, task completion and token overhead separately.
2. Schema-aware transformations, preserving semantic guidance and validation constraints.
3. Protocol robustness: pagination, malformed messages, cancellation, timeout cleanup, backpressure and process termination.
4. Third-party STDIO server compatibility and reproducible benchmarks.
5. Configurable tokenizers and separately measured host/model telemetry where available.
6. Additional transports (e.g. Streamable HTTP), only with explicit transport and security design.

See [AGENTS.md](AGENTS.md) for coding-agent guidance and [CONTRIBUTING.md](CONTRIBUTING.md) for the contributor workflow.
