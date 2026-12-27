import { afterEach, describe, expect, it, vi } from "vitest";
import { PendingRequests, parseRequestTimeout, DEFAULT_REQUEST_TIMEOUT_MS } from "../src/proxy/pending-requests.js";

const request = { method: "tools/call", startedAt: 0, requestTokens: 3, requestBytes: 9 };
afterEach(() => vi.useRealTimers());

describe("pending request lifecycle", () => {
  it("expires only the due request with fake timers", () => {
    vi.useFakeTimers();
    const expired = vi.fn();
    const pending = new PendingRequests(100, expired);
    pending.set(1, request);
    vi.advanceTimersByTime(50);
    pending.set("1", { ...request, startedAt: 50 });
    vi.advanceTimersByTime(50);
    expect(pending.size).toBe(1);
    expect(pending.take(1)).toBeUndefined();
    expect(expired).toHaveBeenCalledExactlyOnceWith(request);
    expect(pending.take("1")?.startedAt).toBe(50);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(100);
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it("removes completed and cancelled entries and timers independently", () => {
    vi.useFakeTimers();
    const expired = vi.fn();
    const pending = new PendingRequests(100, expired);
    pending.set(0, request);
    pending.set("", request);
    expect(pending.take("0")).toBeUndefined();
    expect(pending.take(0)).toEqual(request);
    expect(pending.take(0)).toBeUndefined();
    expect(pending.size).toBe(1);
    expect(pending.take("")).toEqual(request);
    expect(vi.getTimerCount()).toBe(0);
    vi.runAllTimers();
    expect(expired).not.toHaveBeenCalled();
  });

  it("replacing an ID cancels its old timer", () => {
    vi.useFakeTimers();
    const expired = vi.fn();
    const pending = new PendingRequests(100, expired);
    pending.set(1, request);
    vi.advanceTimersByTime(50);
    const replacement = { ...request, method: "ping" };
    pending.set(1, replacement);
    vi.advanceTimersByTime(50);
    expect(expired).not.toHaveBeenCalled();
    vi.advanceTimersByTime(50);
    expect(expired).toHaveBeenCalledExactlyOnceWith(replacement);
    expect(pending.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears all timers on shutdown, idempotently", () => {
    vi.useFakeTimers();
    const expired = vi.fn();
    const pending = new PendingRequests(100, expired);
    pending.set(1, request);
    pending.set("1", request);
    pending.clear();
    pending.clear();
    expect(pending.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    vi.runAllTimers();
    expect(expired).not.toHaveBeenCalled();
  });
});

describe("request timeout configuration", () => {
  it("defaults to 60 seconds and accepts the supported delay range", () => {
    expect(parseRequestTimeout(undefined)).toBe(DEFAULT_REQUEST_TIMEOUT_MS);
    expect(parseRequestTimeout("1")).toBe(1);
    expect(parseRequestTimeout("2147483647")).toBe(2147483647);
  });
  it.each(["", " ", "NaN", "Infinity", "abc", "0", "-1", "1.5", "2147483648"])("rejects invalid delay %j", value => {
    expect(() => parseRequestTimeout(value)).toThrow("Request timeout must be an integer");
  });
});
