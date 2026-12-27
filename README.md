# Lens MCP

**Inspect. Optimize. Observe.**

Lens MCP is an open-source, framework-agnostic developer toolkit for auditing, optimizing, and monitoring Model Context Protocol (MCP) communication.

It helps developers understand the token overhead of MCP tool definitions, identify optimization opportunities, and monitor runtime communication without modifying existing MCP servers.

![License](https://img.shields.io/badge/license-MIT-blue)
![Version](https://img.shields.io/badge/version-0.1.0-blue)
![Tests](https://img.shields.io/badge/tests-21%20passed-brightgreen)

## Why Lens MCP?

As AI agents connect to more MCP servers, tool definitions and protocol messages introduce additional overhead.

But how much overhead does each tool introduce? Can we reduce it without affecting tool execution?

Lens MCP provides visibility into these questions through static analysis, optimization simulation, and runtime monitoring.

## Features

- **Token auditing:** Measure serialized token overhead per tool and server.
- **Schema analysis:** Identify verbose descriptions and expensive tool definitions.
- **Optimization simulation:** Estimate potential savings before enabling runtime optimization.
- **Runtime optimization:** Intercept and optimize tool discovery responses.
- **Observability:** Monitor tool selection, execution success, latency, and payload size.
- **Persistent metrics:** Export runtime metrics in JSONL format.
- **Framework-independent architecture:** Operate at the MCP STDIO transport layer.

## Installation

```bash
npm i @arijitsengupta/lens-mcp
```

Alternatively, use the CLI directly:

```bash
npx lens-mcp --help
```

## Architecture

```mermaid
flowchart TD
    A[AI Agent / MCP Host] <--> B[Lens MCP Proxy]
    B <--> C[Upstream MCP Server]
    B --> D[Token Auditor]
    B --> E[Schema Optimizer]
    B --> F[Runtime Metrics]
    F --> G[JSONL Logs]
```

Lens MCP operates between the MCP host and the upstream server. No upstream server code modifications are required.

## CLI Usage

### Audit

Analyze the tool definitions exposed by an MCP server.

```bash
npx lens-mcp audit -- node server.js
```

Generate a machine-readable report:

```bash
npx lens-mcp audit --json -- node server.js
```

### Optimize

Simulate schema optimization without modifying the original server.

```bash
npx lens-mcp optimize \
  --strategy strip-schema-descriptions \
  -- node server.js
```

Available strategies:

| Strategy | Description |
|---|---|
| `original` | Preserve all tool definitions |
| `strip-schema-descriptions` | Remove supported input schema descriptions |
| `strip-all-descriptions` | Remove tool descriptions and supported schema descriptions |

Description removal is experimental and may affect agent behavior.

### Proxy

Run Lens MCP as runtime middleware.

```bash
npx lens-mcp proxy \
  --strategy strip-schema-descriptions \
  --log ./logs/metrics.jsonl \
  -- node server.js
```

By default, the proxy uses the `original` strategy. Optimization must be explicitly enabled.

### Pending request tracking

The STDIO proxy expires unanswered request tracking after **60,000 ms** by default.
Set `--request-timeout <ms>` on `lens-mcp proxy`, or set
`MCP_LENS_REQUEST_TIMEOUT_MS` when launching the CLI or compiled proxy directly.
The CLI option takes precedence over the environment. Values must be whole
milliseconds from 1 through 2,147,483,647; invalid values fail before starting
an upstream process.

```bash
lens-mcp proxy --request-timeout 120000 --log ./logs/metrics.jsonl -- node server.js
```

This is a **tracking timeout**, not an upstream execution deadline. It does not
send a cancellation, retry the request, kill the server, or produce a JSON-RPC
error. Responses arriving after tracking expires are forwarded unchanged and
are no longer measured or optimized (including late `tools/list` responses).
Increase the timeout if long-running requests must remain correlated.

An MCP `notifications/cancelled` notification removes tracking for its matching
`params.requestId`; numeric and string IDs remain distinct. The notification,
including its reason, is forwarded unchanged, and the upstream server decides
whether to cancel execution. Unknown or invalid cancellation IDs do not affect
other requests. Completion, cancellation and expiry remove the entry and its
timer. Upstream close/error and termination clear all tracking. Client EOF
ends upstream input but keeps tracking until responses drain, expiry or shutdown.

Timeout and cancellation events appear on stderr and in the optional JSONL log
as `request_timeout` and `request_cancelled`. They include method, elapsed
`latencyMs`, request token/byte counts and remaining `pendingRequests`, but no
request IDs, raw arguments, results or cancellation reasons. These events report
tracking lifecycle, **not** tool failure or successful upstream cancellation.
Startup metrics include the effective `requestTimeoutMs`. Existing correlated
response metrics remain unchanged.

## Programmatic Usage

Lens MCP can also be used as a Node.js library.

```typescript
import {
  discoverTools,
  auditServer,
  optimizeTool,
  countTokens
} from "lens-mcp";

const tools = await discoverTools(
  "node",
  ["server.js"]
);

const report = auditServer(tools);

console.log(report);

const optimized = tools.map(tool =>
  optimizeTool(tool, "strip-schema-descriptions")
);

console.log(
  countTokens(JSON.stringify(optimized))
);
```

## Codex Integration

Lens MCP has been experimentally validated with OpenAI Codex.

Add the following configuration to your Codex `config.toml`:

```toml
[mcp_servers.lens_mcp]
command = "npx"
args = [
  "-y",
  "lens-mcp@0.1.0",
  "proxy",
  "--strategy",
  "strip-schema-descriptions",
  "--log",
  "/absolute/path/metrics.jsonl",
  "--",
  "node",
  "/absolute/path/server.js"
]
```

Ensure that `npx` and `node` are accessible to the MCP host. Use absolute executable paths if necessary.

## Experimental Benchmark

Lens MCP was evaluated against a synthetic MCP server containing three tools, using OpenAI Codex as the agentic host.

| Metric | Original | Optimized | Reduction |
|---|---:|---:|---:|
| Tool catalog tokens | 374 | 301 | 19.52% |
| Discovery response tokens | 390 | 317 | 18.72% |
| Discovery response bytes | 1,928 | 1,421 | 26.30% |
| Correct tool selection | 3/3 | 3/3 | — |
| Successful tool execution | 3/3 | 3/3 | — |

An additional offline simulation achieved a 33.42% catalog token reduction using the `strip-all-descriptions` strategy.

The aggressive strategy has not been validated through the same agent benchmark.

These results represent a small proof-of-concept experiment, not a statistically significant evaluation of general agent performance.

## Runtime Observability

Lens MCP captures metrics including:

- MCP method
- Selected tool name
- Execution success
- Round-trip latency
- Request tokens
- Original response tokens
- Forwarded response tokens
- Token savings
- Response payload size
- Session identifier
- Timestamp

Raw tool arguments and response contents are not persisted by the metrics logger.

## Public API

| Function | Purpose |
|---|---|
| `discoverTools()` | Discover MCP server tools |
| `auditTool()` | Analyze an individual tool |
| `auditServer()` | Generate a server-level audit |
| `analyzeSchema()` | Analyze schema descriptions |
| `simulateOptimization()` | Estimate optimization savings |
| `optimizeTool()` | Apply an optimization strategy |
| `countTokens()` | Count serialized text tokens |

## Current Limitations

- STDIO transport support only.
- Token measurement currently uses `o200k_base`.
- Serialized MCP token counts do not represent actual LLM token consumption or billing.
- Description removal may affect tool selection or argument accuracy.
- Optimization currently supports limited JSON Schema traversal.
- Tool discovery pagination is not yet supported by the standalone auditor.
- Compatibility beyond the tested Codex integration has not been established.
- Runtime proxy behavior requires further production hardening.

## Roadmap

- Streamable HTTP transport support
- Model-specific tokenizers
- Semantic description compression
- Advanced schema analysis
- Multi-server auditing
- Agent accuracy benchmarking
- Token budgeting
- Runtime observability dashboard

## Development

```bash
npm install
npm run build
npm test
```

The project currently includes 21 passing unit and integration tests.

## Contributing

Issues, feature requests, benchmark contributions, and pull requests are welcome.

## License

MIT

## Author

Arijit Sengupta || https://www.linkedin.com/in/arijit-sengupta-/
