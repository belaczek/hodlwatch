import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ExchangeConfig } from "@/lib/exchangeApiService";

const mocks = vi.hoisted(() => {
  const constructorCalls: Array<{
    exchangeId: string;
    config: Record<string, unknown> | undefined;
  }> = [];
  const fetchBalance = vi.fn();

  class GoodExchange {
    id = "good";
    name = "Good Exchange";
    has = { privateAPI: true, fetchBalance: true, CORS: true };
    requiredCredentials = {
      apiKey: true,
      secret: true,
      uid: false,
      accountId: false,
      login: false,
      password: false,
      twofa: false,
      privateKey: false,
      walletAddress: false,
      token: false,
    };

    constructor(config?: Record<string, unknown>) {
      constructorCalls.push({ exchangeId: this.id, config });
    }

    fetchBalance = fetchBalance;
  }

  class NoPrivateExchange {
    id = "noprivate";
    name = "No Private API";
    has = { privateAPI: false, fetchBalance: true };

    constructor(config?: Record<string, unknown>) {
      constructorCalls.push({ exchangeId: this.id, config });
    }
  }

  class NoBalanceExchange {
    id = "nobalance";
    name = "No Balance";
    has = { privateAPI: true, fetchBalance: false };

    constructor(config?: Record<string, unknown>) {
      constructorCalls.push({ exchangeId: this.id, config });
    }
  }

  return {
    constructorCalls,
    fetchBalance,
    GoodExchange,
    NoPrivateExchange,
    NoBalanceExchange,
  };
});

vi.mock("ccxt", () => ({
  default: {
    exchanges: ["good", "noprivate", "nobalance"],
    good: mocks.GoodExchange,
    noprivate: mocks.NoPrivateExchange,
    nobalance: mocks.NoBalanceExchange,
  },
}));

import getExchangeApiService from "@/lib/exchangeApiService";

describe("exchangeApiService", () => {
  beforeEach(() => {
    mocks.constructorCalls.length = 0;
    mocks.fetchBalance.mockReset();
  });

  it("lists only exchanges with privateAPI and fetchBalance", () => {
    const service = getExchangeApiService();

    expect(service.getExchangesList()).toEqual([
      { id: "good", name: "Good Exchange" },
    ]);
  });

  it("returns instances for supported exchanges and rejects invalid or prototype ids", () => {
    const service = getExchangeApiService();

    const instance = service.getExchangeInstance("good");
    expect(instance).not.toBe(false);
    if (instance !== false) {
      expect(instance.id).toBe("good");
    }

    expect(service.getExchangeInstance("missing")).toBe(false);
    expect(service.getExchangeInstance("")).toBe(false);
    expect(service.getExchangeInstance("__proto__")).toBe(false);
    expect(service.getExchangeInstance("constructor")).toBe(false);
    expect(service.getExchangeInstance("prototype")).toBe(false);
    expect(service.getExchangeInstance("toString")).toBe(false);
  });

  it("returns required credentials for supported exchanges and defaults otherwise", () => {
    const service = getExchangeApiService();

    expect(service.getExchangeRequiredCredentialsList("good")).toEqual({
      apiKey: true,
      secret: true,
      uid: false,
      accountId: false,
      login: false,
      password: false,
      twofa: false,
      privateKey: false,
      walletAddress: false,
      token: false,
    });

    const defaultCredentials = {
      apiKey: true,
      secret: true,
      uid: false,
      password: false,
    };
    expect(service.getExchangeRequiredCredentialsList()).toEqual(
      defaultCredentials,
    );
    expect(service.getExchangeRequiredCredentialsList("missing")).toEqual(
      defaultCredentials,
    );
    expect(service.getExchangeRequiredCredentialsList("__proto__")).toEqual(
      defaultCredentials,
    );
  });

  it("omits false, null, undefined, and empty proxies before calling ccxt", () => {
    const service = getExchangeApiService();

    const proxyValues: Array<string | false | null | undefined> = [
      false,
      null,
      undefined,
      "",
      "   ",
    ];

    for (const proxy of proxyValues) {
      mocks.constructorCalls.length = 0;
      service.getExchangeInstance("good", {
        apiKey: "key",
        secret: "secret",
        proxy,
      });

      const config = mocks.constructorCalls[0]?.config;
      expect(config).toEqual({ apiKey: "key", secret: "secret" });
      expect(config).not.toHaveProperty("proxy");
      expect(JSON.stringify(config)).not.toContain("false");
    }
  });

  it("passes through a non-empty proxy string to the ccxt constructor", () => {
    const service = getExchangeApiService();

    service.getExchangeInstance("good", {
      apiKey: "key",
      secret: "secret",
      proxy: "https://proxy.example/",
    });

    expect(mocks.constructorCalls[0]?.config).toEqual({
      apiKey: "key",
      secret: "secret",
      proxy: "https://proxy.example/",
    });
  });

  it("only passes string credential fields and allowed keys", () => {
    const service = getExchangeApiService();
    const config = {
      exchangeId: "good",
      apiKey: "key",
      secret: 123,
      uid: null,
      password: "password",
      proxy: false,
      extra: "ignored",
      headers: { injected: true },
    } as unknown as ExchangeConfig;

    service.getExchangeInstance("good", config);

    expect(mocks.constructorCalls[0]?.config).toEqual({
      apiKey: "key",
      password: "password",
    });
  });

  it("fetches account balance with sanitized credentials", async () => {
    const service = getExchangeApiService();
    const balance = {
      info: { error: null },
      total: { BTC: 1 },
      free: { BTC: 0.5 },
      used: { BTC: 0.5 },
    };
    mocks.fetchBalance.mockResolvedValue(balance);

    await expect(
      service.fetchExchangeAccountBalance("good", {
        apiKey: "key",
        secret: "secret",
        proxy: false,
      }),
    ).resolves.toEqual(balance);

    expect(mocks.constructorCalls[0]?.config).toEqual({
      apiKey: "key",
      secret: "secret",
    });
    expect(mocks.fetchBalance).toHaveBeenCalledTimes(1);
  });

  it("throws when exchange info reports an error instead of returning balance", async () => {
    const service = getExchangeApiService();
    mocks.fetchBalance.mockResolvedValue({
      info: { error: "invalid api key" },
      total: { BTC: 1 },
    });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      service.fetchExchangeAccountBalance("good", {
        apiKey: "key",
        secret: "secret",
      }),
    ).rejects.toThrow("invalid api key");

    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    logSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("rejects balances for unsupported exchanges before calling fetchBalance", async () => {
    const service = getExchangeApiService();

    await expect(
      service.fetchExchangeAccountBalance("__proto__", {
        apiKey: "key",
        secret: "secret",
      }),
    ).rejects.toThrow(/not supported/);

    expect(mocks.fetchBalance).not.toHaveBeenCalled();
  });

  it("propagates fetchBalance errors without logging", async () => {
    const service = getExchangeApiService();
    mocks.fetchBalance.mockRejectedValue(new Error("connection failed"));
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      service.testExchangeConnection("good", {
        apiKey: "key",
        secret: "secret",
      }),
    ).rejects.toThrow("connection failed");

    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    logSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("testExchangeConnection returns balance data on success", async () => {
    const service = getExchangeApiService();
    const balance = { info: {}, total: { ETH: 2 } };
    mocks.fetchBalance.mockResolvedValue(balance);

    await expect(
      service.testExchangeConnection("good", {
        apiKey: "key",
        secret: "secret",
      }),
    ).resolves.toEqual(balance);
  });

  it("loads the real ccxt default export in Vitest", async () => {
    const actual = await vi.importActual<{ default: unknown }>("ccxt");
    expect(actual.default).toBeDefined();
    expect(typeof (actual.default as { exchanges?: unknown }).exchanges).toBe(
      "object",
    );
  });
});
