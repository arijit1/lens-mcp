import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

function startProxy(timeout = "100", options: string[] = []) {
  const directory = mkdtempSync(join(tmpdir(), "lens-tracking-"));
  const log = join(directory, "metrics.jsonl");
  const child = spawn(process.execPath, ["dist/cli.js", "proxy", "--log", log, ...options,
    "--", process.execPath, "tests/fixtures/tracking-server.mjs"], {
    env: { ...process.env, MCP_LENS_REQUEST_TIMEOUT_MS: timeout },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", data => { stderr += data; });
  const lines: string[] = [];
  const reader = createInterface({ input: child.stdout });
  reader.on("line", line => lines.push(line));
  const closed = new Promise<number | null>(resolve => child.once("close", resolve));
  const send = (message: unknown) => child.stdin.write(JSON.stringify(message) + "\n");
  const metrics = () => {
    try { return readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line)); }
    catch { return []; }
  };
  return { child, lines, send, metrics, stderr: () => stderr, async close() {
    child.stdin.end();
    await closed;
    reader.close();
    rmSync(directory, { recursive: true, force: true });
  }};
}

async function waitFor(predicate: () => boolean) {
  const deadline = Date.now() + 8000;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for synthetic proxy fixture");
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

// Child-process checks use explicit server acknowledgements, not startup sleeps.
describe("proxy tracking lifecycle", () => {
  it("expires tracking while forwarding a late response unchanged", async () => {
    const proxy = startProxy();
    try {
      proxy.send({ jsonrpc: "2.0", id: 7, method: "hold", params: { value: "synthetic-private-payload" } });
      await waitFor(() => proxy.lines.some(line => JSON.parse(line).method === "fixture/held"));
      await waitFor(() => proxy.metrics().some(metric => metric.event === "request_timeout"));
      proxy.send({ jsonrpc: "2.0", method: "release", params: { requestId: 7 } });
      const expected = JSON.stringify({ jsonrpc: "2.0", id: 7, result: { value: "synthetic-private-payload" } });
      await waitFor(() => proxy.lines.includes(expected));
      expect(proxy.metrics().filter(metric => metric.event === "request_timeout")).toHaveLength(1);
      expect(proxy.metrics().some(metric => metric.originalResponseTokens !== undefined)).toBe(false);
      expect(JSON.stringify(proxy.metrics())).not.toContain("synthetic-private-payload");
    } finally { await proxy.close(); }
  }, 15000);

  it("does not optimize a late tools/list response", async () => {
    const proxy = startProxy("50", ["--strategy", "strip-all-descriptions"]);
    try {
      const result = { tools: [{ name: "synthetic", description: "Must remain intact", inputSchema: { type: "object", description: "Keep this too" } }] };
      proxy.send({ jsonrpc: "2.0", id: "catalog", method: "tools/list", params: { result } });
      await waitFor(() => proxy.metrics().some(metric => metric.event === "request_timeout"));
      proxy.send({ jsonrpc: "2.0", method: "release", params: { requestId: "catalog" } });
      const expected = JSON.stringify({ jsonrpc: "2.0", id: "catalog", result });
      await waitFor(() => proxy.lines.includes(expected));
      expect(proxy.lines).toContain(expected);
    } finally { await proxy.close(); }
  }, 15000);

  it("rejects invalid configuration before starting the upstream", async () => {
    const proxy = startProxy("0");
    try {
      await waitFor(() => proxy.child.exitCode !== null);
      expect(proxy.child.exitCode).toBe(1);
      expect(proxy.stderr()).toContain("Request timeout must be an integer");
      expect(proxy.stderr()).not.toContain("Proxy started");
      expect(proxy.lines).toEqual([]);
    } finally { await proxy.close(); }
  }, 15000);

  it("continues forwarding when metrics cannot be written", async () => {
    const proxy = startProxy("50", ["--log", "."]);
    try {
      proxy.send({ jsonrpc: "2.0", id: 3, method: "ping" });
      await waitFor(() => proxy.lines.some(line => JSON.parse(line).id === 3));
      expect(proxy.stderr()).toContain("Unable to write metrics");
      expect(JSON.parse(proxy.lines[0]).result).toEqual({ ok: true });
    } finally { await proxy.close(); }
  }, 15000);

  it("cancels only the matching typed ID and forwards cancellation and late replies", async () => {
    const proxy = startProxy("1000");
    try {
      proxy.send({ jsonrpc: "2.0", id: 5, method: "hold", params: { value: "number" } });
      proxy.send({ jsonrpc: "2.0", id: "5", method: "hold", params: { value: "string" } });
      await waitFor(() => proxy.lines.filter(line => JSON.parse(line).method === "fixture/held").length === 2);
      const params = { requestId: 5, reason: "synthetic-secret-reason" };
      proxy.send({ jsonrpc: "2.0", method: "notifications/cancelled", params });
      proxy.send({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: "unknown" } });
      proxy.send({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: null } });
      await waitFor(() => proxy.lines.filter(line => JSON.parse(line).method === "fixture/cancelled").length === 3);
      expect(proxy.lines).toContain(JSON.stringify({ jsonrpc: "2.0", method: "fixture/cancelled", params }));
      proxy.send({ jsonrpc: "2.0", method: "release", params: { requestId: 5 } });
      proxy.send({ jsonrpc: "2.0", method: "release", params: { requestId: "5" } });
      await waitFor(() => proxy.lines.filter(line => JSON.parse(line).result).length === 2);
      expect(proxy.lines).toContain(JSON.stringify({ jsonrpc: "2.0", id: 5, result: { value: "number" } }));
      expect(proxy.lines).toContain(JSON.stringify({ jsonrpc: "2.0", id: "5", result: { value: "string" } }));
      expect(proxy.metrics().filter(metric => metric.event === "request_cancelled")).toHaveLength(1);
      expect(proxy.metrics().find(metric => metric.event === "request_cancelled").pendingRequests).toBe(1);
      expect(proxy.metrics().filter(metric => metric.originalResponseTokens !== undefined)).toHaveLength(1);
      await new Promise(resolve => setTimeout(resolve, 1100));
      expect(proxy.metrics().some(metric => metric.event === "request_timeout")).toBe(false);
      expect(JSON.stringify(proxy.metrics())).not.toContain("synthetic-secret-reason");
    } finally { await proxy.close(); }
  }, 15000);

  it("allows a CLI timeout to override the environment", async () => {
    const proxy = startProxy("invalid", ["--request-timeout", "50"]);
    try {
      proxy.send({ jsonrpc: "2.0", id: "expiry", method: "hold" });
      await waitFor(() => proxy.metrics().some(metric => metric.event === "request_timeout"));
      expect(proxy.metrics().find(metric => metric.event === "proxy_started").requestTimeoutMs).toBe(50);
    } finally { await proxy.close(); }
  }, 15000);

  it("correlates and optimizes responses drained after client EOF", async () => {
    const proxy = startProxy("60000", ["--strategy", "strip-all-descriptions"]);
    try {
      const result = { tools: [{ name: "synthetic", description: "Remove this", inputSchema: { type: "object", description: "Remove this too" } }] };
      proxy.send({ jsonrpc: "2.0", id: "eof", method: "tools/list", params: { result, respondOnEof: true } });
      await waitFor(() => proxy.lines.some(line => JSON.parse(line).method === "fixture/held"));
      proxy.child.stdin.end();
      await waitFor(() => proxy.child.exitCode !== null);
      expect(proxy.child.exitCode).toBe(0);
      const response = proxy.lines.map(line => JSON.parse(line)).find(message => message.id === "eof");
      expect(response).toEqual({ jsonrpc: "2.0", id: "eof", result: { tools: [{ name: "synthetic", inputSchema: { type: "object" } }] } });
      const completed = proxy.metrics().filter(metric => metric.originalResponseTokens !== undefined);
      expect(completed).toHaveLength(1);
      expect(completed[0].method).toBe("tools/list");
      expect(completed[0].savedTokens).toBeGreaterThan(0);
      expect(proxy.metrics().some(metric => metric.event === "request_timeout")).toBe(false);
    } finally { await proxy.close(); }
  }, 15000);

  it("exits after upstream shutdown with outstanding long-lived tracking", async () => {
    const proxy = startProxy("60000");
    try {
      proxy.send({ jsonrpc: "2.0", id: 1, method: "hold" });
      await waitFor(() => proxy.lines.length === 1);
      proxy.send({ jsonrpc: "2.0", method: "shutdown" });
      await waitFor(() => proxy.child.exitCode !== null);
      expect(proxy.child.exitCode).toBe(0);
      expect(proxy.metrics().some(metric => metric.event === "request_timeout")).toBe(false);
    } finally { await proxy.close(); }
  }, 15000);
});
