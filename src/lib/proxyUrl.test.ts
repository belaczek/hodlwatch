import { describe, expect, it } from "vitest";
import {
  isValidProxyUrl,
  normalizeProxyUrl,
  sanitizeProxyUrl,
} from "@/lib/proxyUrl";

describe("proxyUrl", () => {
  it("accepts https proxy URLs", () => {
    expect(isValidProxyUrl("https://proxy.example.com/")).toBe(true);
    expect(isValidProxyUrl("https://proxy.example.com")).toBe(true);
  });

  it("allows plain http only for loopback hosts", () => {
    expect(isValidProxyUrl("http://localhost:8080/")).toBe(true);
    expect(isValidProxyUrl("http://127.0.0.1:8080/")).toBe(true);
    expect(isValidProxyUrl("http://example.com/")).toBe(false);
    expect(isValidProxyUrl("http://localhost.evil.example/")).toBe(false);
  });

  it("rejects embedded credentials and non-http protocols", () => {
    expect(isValidProxyUrl("https://user:pass@proxy.example.com/")).toBe(false);
    expect(isValidProxyUrl("http://user@localhost:8080/")).toBe(false);
    expect(isValidProxyUrl("javascript:alert(1)")).toBe(false);
    expect(isValidProxyUrl("")).toBe(false);
    expect(isValidProxyUrl("not a url")).toBe(false);
  });

  it("normalizes trailing slashes for ccxt", () => {
    expect(normalizeProxyUrl("https://proxy.example.com")).toBe(
      "https://proxy.example.com/",
    );
    expect(normalizeProxyUrl(" https://proxy.example.com/ ")).toBe(
      "https://proxy.example.com/",
    );
  });

  it("sanitizes untrusted values", () => {
    expect(sanitizeProxyUrl("https://proxy.example.com")).toBe(
      "https://proxy.example.com/",
    );
    expect(sanitizeProxyUrl("http://insecure.example.com/")).toBeUndefined();
    expect(sanitizeProxyUrl(false)).toBeUndefined();
    expect(sanitizeProxyUrl({})).toBeUndefined();
  });
});
