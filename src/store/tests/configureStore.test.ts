import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import {
  DEFAULT_PROXY_URL,
  DEFAULT_QUOTE_SYMBOL,
  TF_1D,
  TF_1M,
  TIME_FRAMES,
} from "@/lib/constants";
import type { QuoteSymbol, TimeFrameId } from "@/lib/constants";
import { clearStorage, loadState, saveState } from "@/lib/localStorage";
import { resumePersistence, suspendPersistence } from "@/lib/persistence";
import { makeStore, migratePersistedState } from "@/store/configureStore";
import { setExchangeCredentials } from "@/store/modules/apiKeys";
import { setAppInitialized, setQuoteCurrency, startDemoMode } from "@/store/modules/core";

afterEach(() => {
  resumePersistence();
  vi.useRealTimers();
  localStorage.clear();
});

describe("persisted state migration", () => {
  test("merges partial legacy persisted state with defaults", () => {
    const state = migratePersistedState({
      core: { init: true, quoteSymbol: "EUR" },
      priceData: { timeframe: TF_1D },
      portfolio: {
        coinmate: {
          loading: false,
          error: null,
          lastUpdated: 123,
          data: { BTC: 1.5 },
        },
      },
      apiKeys: {
        useGlobalApiProxy: true,
        globalProxyUrl: "https://proxy.example/",
        data: {
          coinmate: {
            exchangeId: "coinmate",
            apiKey: "key",
            secret: "secret",
          },
        },
      },
    });

    expect(state.core).toEqual({
      init: true,
      serviceWorkerUpdated: false,
      mode: "live",
      exchangeFilterId: null,
      symbolFilterId: null,
      quoteSymbol: "EUR",
    });
    expect(state.priceData).toEqual({
      histoDataLoading: false,
      histoDataError: false,
      histoDataLastUpdated: null,
      histoData: {},
      timeframe: TF_1D,
      currentPriceDataLoading: false,
      currentPriceDataError: false,
      currentPriceDataLastUpdated: null,
      currentPriceData: {},
    });
    expect(state.portfolio).toEqual({
      coinmate: {
        loading: false,
        error: null,
        lastUpdated: 123,
        data: { BTC: 1.5 },
      },
    });
    expect(state.apiKeys).toEqual({
      useGlobalApiProxy: true,
      globalProxyUrl: "https://proxy.example/",
      data: {
        coinmate: {
          exchangeId: "coinmate",
          apiKey: "key",
          secret: "secret",
        },
      },
    });
    expect(state.exchanges).toEqual({
      lastUpdated: null,
      loading: false,
      error: false,
      data: [],
    });
    expect(state.modals).toEqual({ modalType: null });
  });

  test("returns defaults for invalid or missing persisted values", () => {
    for (const raw of [undefined, null, 42, "nope", [], true]) {
      const state = migratePersistedState(raw);
      expect(state.core.quoteSymbol).toBe(DEFAULT_QUOTE_SYMBOL);
      expect(state.core.init).toBe(false);
      expect(state.portfolio).toEqual({});
      expect(state.apiKeys.data).toEqual({});
      expect(state.priceData.timeframe).toBe(TF_1M);
    }
  });

  test("rejects invalid field types instead of crashing", () => {
    const state = migratePersistedState({
      core: { init: "yes", quoteSymbol: "NOPE" },
      portfolio: {
        bad: "not-an-object",
        coinmate: {
          loading: "yes",
          error: null,
          lastUpdated: "x",
          data: { BTC: 1, LTC: "2", ETH: Infinity },
        },
      },
      priceData: { timeframe: "NOPE" },
      apiKeys: {
        useGlobalApiProxy: "yes",
        globalProxyUrl: 42,
        data: {
          coinmate: {
            exchangeId: "coinmate",
            apiKey: "key",
            secret: 123,
            extra: "drop",
          },
          bad: "not-an-object",
        },
      },
    });

    expect(state.core.init).toBe(false);
    expect(state.core.quoteSymbol).toBe(DEFAULT_QUOTE_SYMBOL);
    expect(state.priceData.timeframe).toBe(TF_1M);
    expect(state.portfolio).toEqual({
      coinmate: {
        loading: false,
        error: null,
        lastUpdated: null,
        data: { BTC: 1 },
      },
    });
    expect(state.apiKeys).toEqual({
      useGlobalApiProxy: false,
      globalProxyUrl: DEFAULT_PROXY_URL,
      data: {
        coinmate: {
          exchangeId: "coinmate",
          apiKey: "key",
        },
      },
    });
  });

  test("sanitizes the data mode, defaulting invalid values to live", () => {
    const demo = migratePersistedState({ core: { init: true, mode: "demo" } });
    expect(demo.core.mode).toBe("demo");

    const invalid = migratePersistedState({ core: { init: true, mode: "NOPE" } });
    expect(invalid.core.mode).toBe("live");

    const missing = migratePersistedState({ core: { init: true } });
    expect(missing.core.mode).toBe("live");
  });

  test("accepts the plain imported apiKeys map shape and drops extra fields", () => {
    const state = migratePersistedState({
      core: { init: true },
      apiKeys: {
        binance: {
          exchangeId: "binance",
          apiKey: "key",
          secret: "secret",
          evil: "drop",
        },
      },
    });

    expect(state.core.init).toBe(true);
    expect(state.apiKeys.data).toEqual({
      binance: {
        exchangeId: "binance",
        apiKey: "key",
        secret: "secret",
      },
    });
  });

  test("strips prototype pollution keys", () => {
    const malicious = JSON.parse(
      '{"core":{"init":true},"portfolio":{"__proto__":{"polluted":true},"constructor":{"loading":false,"data":{}},"coinmate":{"loading":false,"data":{"__proto__":1,"BTC":2}}},"apiKeys":{"__proto__":{"polluted":true},"data":{"__proto__":{"apiKey":"bad"},"constructor":{"apiKey":"bad"},"binance":{"exchangeId":"binance","apiKey":"key"}}}}',
    ) as unknown;

    const state = migratePersistedState(malicious);

    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(state.portfolio, "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(state.portfolio, "constructor")).toBe(false);
    expect(state.portfolio).toEqual({
      coinmate: {
        loading: false,
        error: null,
        lastUpdated: null,
        data: { BTC: 2 },
      },
    });
    expect(Object.keys(state.apiKeys.data)).toEqual(["binance"]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  test("makeStore loads and merges legacy localStorage state", () => {
    saveState({
      core: { init: true, quoteSymbol: "EUR" },
      priceData: { timeframe: TF_1D },
      portfolio: {
        coinmate: {
          loading: false,
          error: null,
          lastUpdated: 10,
          data: { BTC: 1 },
        },
      },
      apiKeys: {
        useGlobalApiProxy: false,
        globalProxyUrl: DEFAULT_PROXY_URL,
        data: { coinmate: { exchangeId: "coinmate", apiKey: "key" } },
      },
    });

    const store = makeStore();
    const state = store.getState();
    expect(state.core.init).toBe(true);
    expect(state.core.quoteSymbol).toBe<QuoteSymbol>("EUR");
    expect(state.priceData.timeframe).toBe<TimeFrameId>(TF_1D);
    expect(state.portfolio.coinmate.data).toEqual({ BTC: 1 });
    expect(state.apiKeys.data.coinmate).toEqual({
      exchangeId: "coinmate",
      apiKey: "key",
    });
  });

  test("makeStore survives corrupt localStorage JSON", () => {
    localStorage.setItem("state", "{not valid json");
    const store = makeStore();
    expect(store.getState().core.init).toBe(false);
    expect(store.getState().core.quoteSymbol).toBe(DEFAULT_QUOTE_SYMBOL);
  });

  test("makeStore merges explicit preloaded state over defaults", () => {
    const store = makeStore({
      core: {
        init: true,
        serviceWorkerUpdated: false,
        mode: "live",
        exchangeFilterId: null,
        symbolFilterId: null,
        quoteSymbol: "CZK",
      },
    });
    expect(store.getState().core.init).toBe(true);
    expect(store.getState().core.quoteSymbol).toBe("CZK");
    expect(store.getState().priceData.timeframe).toBe(TF_1M);
  });
});

describe("persistence subscription", () => {
  test("persists the exact legacy shape after throttled changes flush", () => {
    vi.useFakeTimers();
    const store = makeStore();

    store.dispatch(setAppInitialized());
    store.dispatch(setQuoteCurrency("EUR"));
    store.dispatch(
      setExchangeCredentials({
        exchangeId: "coinmate",
        apiKey: "key",
        secret: "secret",
      }),
    );
    store.dispatch({ type: "PRICE_DATA_SET_TIMEFRAME", payload: TF_1D });
    store.dispatch({
      type: "PORTFOLIO_DATA_SUCCESS",
      payload: { exchangeId: "coinmate", data: { BTC: 2 } },
    });
    store.dispatch({
      type: "SET_EXCHANGE_FILTER",
      payload: "coinmate",
    });
    vi.advanceTimersByTime(500);

    const persisted = loadState() as Record<string, unknown>;
    expect(Object.keys(persisted).sort()).toEqual(
      ["apiKeys", "core", "portfolio", "priceData"].sort(),
    );
    expect(persisted.core).toEqual({ init: true, quoteSymbol: "EUR", mode: "live" });
    expect(persisted.priceData).toEqual({ timeframe: TF_1D });
    expect(persisted.apiKeys).toEqual({
      useGlobalApiProxy: false,
      globalProxyUrl: DEFAULT_PROXY_URL,
      data: {
        coinmate: {
          exchangeId: "coinmate",
          apiKey: "key",
          secret: "secret",
        },
      },
    });
    expect(persisted.portfolio).toMatchObject({
      coinmate: {
        loading: false,
        error: null,
        data: { BTC: 2 },
      },
    });
  });

  test("throttles subsequent persistence writes to 500ms", () => {
    vi.useFakeTimers();
    const store = makeStore();

    store.dispatch(setQuoteCurrency("EUR"));
    const first = loadState() as { core: { quoteSymbol: string } };
    expect(first.core.quoteSymbol).toBe("EUR");

    store.dispatch(setQuoteCurrency("CZK"));
    const stillFirst = loadState() as { core: { quoteSymbol: string } };
    expect(stillFirst.core.quoteSymbol).toBe("EUR");

    vi.advanceTimersByTime(499);
    const beforeWindow = loadState() as { core: { quoteSymbol: string } };
    expect(beforeWindow.core.quoteSymbol).toBe("EUR");

    vi.advanceTimersByTime(1);
    const afterWindow = loadState() as { core: { quoteSymbol: string } };
    expect(afterWindow.core.quoteSymbol).toBe("CZK");
  });

  test("does not overwrite storage after persistence is suspended and storage is cleared", () => {
    vi.useFakeTimers();
    const store = makeStore();
    store.dispatch(setQuoteCurrency("EUR"));

    suspendPersistence();
    clearStorage();
    store.dispatch(setQuoteCurrency("CZK"));
    window.dispatchEvent(new Event("pagehide"));
    vi.advanceTimersByTime(500);

    expect(loadState()).toBeUndefined();
  });

  test("persists demo mode in core", () => {
    vi.useFakeTimers();
    const store = makeStore();
    store.dispatch(startDemoMode());
    vi.advanceTimersByTime(500);

    const persisted = loadState() as { core: { mode: string } };
    expect(persisted.core.mode).toBe("demo");
  });

  test("TIME_FRAMES contains only the supported persisted timeframes", () => {
    expect(Object.keys(TIME_FRAMES)).toContain(TF_1D);
    expect(Object.keys(TIME_FRAMES)).toContain(TF_1M);
  });
});
