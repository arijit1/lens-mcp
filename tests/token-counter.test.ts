import { describe, it, expect } from "vitest";
import { countTokens } from "../src/utils/token-counter.js";

describe("Token Counter", () => {
  it("returns zero for empty input", () => {
    expect(countTokens("")).toBe(0);
  });

  it("counts non-empty input", () => {
    expect(countTokens("Hello world")).toBeGreaterThan(0);
  });

  it("counts get_weather correctly", () => {
    expect(countTokens("get_weather")).toBe(2);
  });

  it("counts repeated input consistently", () => {
    const text = "MCP Lens token auditor";
    expect(countTokens(text)).toBe(countTokens(text));
  });
});