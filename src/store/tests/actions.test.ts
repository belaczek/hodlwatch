import { beforeEach, describe, expect, test, vi } from "vitest";
import { DEFAULT_PROXY_URL, TF_1M } from "@/lib/constants";
import type { RootState } from "@/lib/types";
import {
  changeQuoteCurrency,
  deleteApiKeys,
  fetchInitData,
  saveApiCredentials,
} from "@/store/actions";
import { makeStore } from "@/store/configureStore";
import { initExchangesList } from "@/store/modules/exchanges";
import {
  fetchCurrentPriceData,
  fetchHistoData,
} from "@/store/modules/priceData";

const toastMock = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}));

const exchangeServiceMock = vi.hoisted(() => ({
  fetchExchangeAccountBalance: vi.fn(),
  testExchangeConnection: vi.fn(),
  getExchangesList: vi.fn(),
  getExchangeInstance: vi.fn(),
  getExchangeRequiredCredentialsList: vi.fn(),
}));

const getExchangeApiServiceMock = vi.hoisted(() =>
  vi.fn(() => exchangeServiceMock),
);

const priceDataServiceMock = vi.hoisted(() => ({
  fetchOHLCV: vi.fn(),
  fetchCurrentPrice: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: toastMock }));
vi.mock("@/lib/exchangeApiService", () => ({
  default: getExchangeApiServiceMock,
}));
vi.mock("@/lib/priceDataService", () => priceDataServiceMock);

const createBaseState = (): RootState => makeStore().getState();

const createStoreWithState = (overrides: Partial<RootState> = {}) => {
  const base = createBaseState();
  return makeStore({
    ...base,
    ...overrides,
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  getExchangeApiServiceMock.mockReset();
  getExchangeApiServiceMock.mockImplementation(() => exchangeServiceMock);
  exchangeServiceMock.getExchangesList.mockReturnValue([
    { id: "coinmate", name: "CoinMate" },
    { id: "bittrex", name: "Bittrex" },
  ]);
  exchangeServiceMock.fetchExchangeAccountBalance.mockResolvedValue({
    total: { BTC: 1 },
  });
  exchangeServiceMock.testExchangeConnection.mockResolvedValue({});
  exchangeServiceMock.getExchangeInstance.mockReturnValue(false);
  exchangeServiceMock.getExchangeRequiredCredentialsList.mockReturnValue({
    apiKey: true,
    secret: true,
    uid: false,
    password: false,
  });
  priceDataServiceMock.fetchOHLCV.mockResolvedValue({
    BTC: [{ time: 1, close: 100, high: 110, low: 90, open: 99 }],
  });
  priceDataServiceMock.fetchCurrentPrice.mockResolvedValue({ BTC: 100 });
});

describe("fetchInitData", () => {
  test("fetches exchanges, portfolio, current prices and histo data", async () => {
    const base = createBaseState();
    const store = makeStore({
      ...base,
      apiKeys: {
        ...base.apiKeys,
        data: {
          coinmate: {
            exchangeId: "coinmate",
            apiKey: "key",
            secret: "secret",
          },
        },
      },
    });

    await store.dispatch(fetchInitData());

    expect(getExchangeApiServiceMock).toHaveBeenCalled();
    expect(exchangeServiceMock.getExchangesList).toHaveBeenCalledTimes(1);
    expect(
      exchangeServiceMock.fetchExchangeAccountBalance,
    ).toHaveBeenCalledWith(
      "coinmate",
      expect.objectContaining({
        apiKey: "key",
        secret: "secret",
      }),
    );
    const passedCredentials = exchangeServiceMock.fetchExchangeAccountBalance
      .mock.calls[0]?.[1] as Record<string, unknown> | undefined;
    expect(passedCredentials).not.toHaveProperty("exchangeId");
    expect(priceDataServiceMock.fetchCurrentPrice).toHaveBeenCalledWith({
      quoteSymbol: "USD",
      baseSymbols: ["BTC"],
    });
    expect(priceDataServiceMock.fetchOHLCV).toHaveBeenCalledWith({
      timeframe: TF_1M,
      quoteSymbol: "USD",
      baseSymbols: ["BTC"],
    });

    const state = store.getState();
    expect(state.exchanges.data).toEqual([
      { id: "coinmate", name: "CoinMate" },
      { id: "bittrex", name: "Bittrex" },
    ]);
    expect(state.portfolio.coinmate.data).toEqual({ BTC: 1 });
    expect(state.priceData.currentPriceData).toEqual({ BTC: 100 });
    expect(state.priceData.histoData).toEqual({
      BTC: [{ time: 1, close: 100, high: 110, low: 90, open: 99 }],
    });
  });

  test("propagates initExchangesList failures after storing the error", async () => {
    const store = createStoreWithState();
    exchangeServiceMock.getExchangesList.mockImplementation(() => {
      throw new Error("exchange failure");
    });

    await expect(store.dispatch(initExchangesList())).rejects.toThrow(
      "exchange failure",
    );
    expect(store.getState().exchanges.error).toBeInstanceOf(Error);
    expect(store.getState().exchanges.loading).toBe(false);
  });
});

describe("saveApiCredentials", () => {
  test("ignores empty credentials", async () => {
    const store = createStoreWithState();
    const before = store.getState();

    await store.dispatch(saveApiCredentials({}));
    await store.dispatch(saveApiCredentials(null));
    await store.dispatch(saveApiCredentials(undefined));

    expect(store.getState()).toEqual(before);
    expect(toastMock.success).not.toHaveBeenCalled();
    expect(
      exchangeServiceMock.fetchExchangeAccountBalance,
    ).not.toHaveBeenCalled();
    expect(priceDataServiceMock.fetchCurrentPrice).not.toHaveBeenCalled();
  });

  test("saves credentials, toasts success and refetches portfolio and prices", async () => {
    const store = createStoreWithState();

    await store.dispatch(
      saveApiCredentials({
        exchangeId: "coinmate",
        apiKey: "key",
        secret: "secret",
        proxy: "https://proxy.example/",
      }),
    );

    expect(toastMock.success).toHaveBeenCalledWith("Api credentials saved");
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(store.getState().apiKeys.data.coinmate).toEqual({
      exchangeId: "coinmate",
      apiKey: "key",
      secret: "secret",
      uid: undefined,
      password: undefined,
      proxy: "https://proxy.example/",
    });
    expect(
      exchangeServiceMock.fetchExchangeAccountBalance,
    ).toHaveBeenCalledWith(
      "coinmate",
      expect.objectContaining({
        apiKey: "key",
        secret: "secret",
        proxy: "https://proxy.example/",
      }),
    );
    expect(priceDataServiceMock.fetchCurrentPrice).toHaveBeenCalledWith({
      quoteSymbol: "USD",
      baseSymbols: ["BTC"],
    });
    expect(priceDataServiceMock.fetchOHLCV).toHaveBeenCalled();
    expect(store.getState().portfolio.coinmate.data).toEqual({ BTC: 1 });
  });

  test("portfolio failure clears data, toasts exchange name and continues price fetch", async () => {
    const base = createBaseState();
    const store = makeStore({
      ...base,
      exchanges: {
        ...base.exchanges,
        data: [{ id: "coinmate", name: "CoinMate" }],
      },
    });
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    exchangeServiceMock.fetchExchangeAccountBalance.mockRejectedValue(
      new Error("network down"),
    );

    await store.dispatch(
      saveApiCredentials({
        exchangeId: "coinmate",
        apiKey: "key",
        secret: "secret",
      }),
    );

    expect(toastMock.success).toHaveBeenCalledWith("Api credentials saved");
    expect(toastMock.error).toHaveBeenCalledWith(
      "Failed to fetch data from CoinMate",
    );
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    const portfolio = store.getState().portfolio.coinmate;
    expect(portfolio?.data).toEqual({});
    expect(portfolio?.loading).toBe(false);
    expect(portfolio?.error).toBeInstanceOf(Error);
    expect(store.getState().apiKeys.data.coinmate?.apiKey).toBe("key");
    expect(priceDataServiceMock.fetchCurrentPrice).toHaveBeenCalled();
    expect(priceDataServiceMock.fetchOHLCV).toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });

  test("uses global proxy when enabled", async () => {
    const base = createBaseState();
    const store = makeStore({
      ...base,
      apiKeys: {
        useGlobalApiProxy: true,
        globalProxyUrl: DEFAULT_PROXY_URL,
        data: {},
      },
    });
    exchangeServiceMock.fetchExchangeAccountBalance.mockResolvedValue({
      total: {},
    });
    priceDataServiceMock.fetchCurrentPrice.mockResolvedValue({});
    priceDataServiceMock.fetchOHLCV.mockResolvedValue({});

    await store.dispatch(
      saveApiCredentials({
        exchangeId: "coinmate",
        apiKey: "key",
        secret: "secret",
      }),
    );

    expect(
      exchangeServiceMock.fetchExchangeAccountBalance,
    ).toHaveBeenCalledWith(
      "coinmate",
      expect.objectContaining({ proxy: DEFAULT_PROXY_URL }),
    );
  });
});

describe("changeQuoteCurrency", () => {
  test("changes core quote symbol then refetches current and histo data", async () => {
    const base = createBaseState();
    const store = makeStore({
      ...base,
      portfolio: {
        coinmate: {
          loading: false,
          error: null,
          lastUpdated: 1,
          data: { BTC: 1 },
        },
      },
    });

    await store.dispatch(changeQuoteCurrency("EUR"));

    expect(store.getState().core.quoteSymbol).toBe("EUR");
    expect(priceDataServiceMock.fetchCurrentPrice).toHaveBeenCalledWith({
      quoteSymbol: "EUR",
      baseSymbols: ["BTC"],
    });
    expect(priceDataServiceMock.fetchOHLCV).toHaveBeenCalledWith({
      timeframe: TF_1M,
      quoteSymbol: "EUR",
      baseSymbols: ["BTC"],
    });
  });

  test("ignores empty currency", async () => {
    const store = createStoreWithState();
    await store.dispatch(changeQuoteCurrency(""));
    await store.dispatch(changeQuoteCurrency(null));
    expect(priceDataServiceMock.fetchCurrentPrice).not.toHaveBeenCalled();
    expect(priceDataServiceMock.fetchOHLCV).not.toHaveBeenCalled();
  });

  test("falls back to default quote symbol for unsupported currency", async () => {
    const base = createBaseState();
    const store = makeStore({
      ...base,
      core: { ...base.core, quoteSymbol: "EUR" },
    });
    priceDataServiceMock.fetchCurrentPrice.mockResolvedValue({});
    priceDataServiceMock.fetchOHLCV.mockResolvedValue({});

    await store.dispatch(changeQuoteCurrency("EURO"));

    expect(store.getState().core.quoteSymbol).toBe("USD");
  });
});

describe("deleteApiKeys", () => {
  test("removes credentials and portfolio data, refetches prices and warns", async () => {
    const base = createBaseState();
    const store = makeStore({
      ...base,
      apiKeys: {
        ...base.apiKeys,
        data: {
          coinmate: { exchangeId: "coinmate", apiKey: "key", secret: "secret" },
        },
      },
      portfolio: {
        coinmate: {
          loading: false,
          error: null,
          lastUpdated: 1,
          data: { BTC: 1 },
        },
      },
    });

    await store.dispatch(deleteApiKeys("coinmate"));

    expect(store.getState().apiKeys.data).toEqual({});
    expect(store.getState().portfolio).toEqual({});
    expect(priceDataServiceMock.fetchCurrentPrice).toHaveBeenCalledWith({
      quoteSymbol: "USD",
      baseSymbols: [],
    });
    expect(priceDataServiceMock.fetchOHLCV).toHaveBeenCalledWith({
      timeframe: TF_1M,
      quoteSymbol: "USD",
      baseSymbols: [],
    });
    expect(toastMock.warning).toHaveBeenCalledWith(
      "Exchange successfully removed",
    );
  });

  test("ignores empty exchange id", async () => {
    const store = createStoreWithState();
    await store.dispatch(deleteApiKeys(""));
    await store.dispatch(deleteApiKeys(null));
    expect(toastMock.warning).not.toHaveBeenCalled();
    expect(priceDataServiceMock.fetchCurrentPrice).not.toHaveBeenCalled();
  });
});

describe("priceData thunk failures", () => {
  test("current price failure toasts exact message and stores error", async () => {
    const base = createBaseState();
    const store = makeStore({
      ...base,
      portfolio: {
        coinmate: {
          loading: false,
          error: null,
          lastUpdated: 1,
          data: { BTC: 1 },
        },
      },
    });
    priceDataServiceMock.fetchCurrentPrice.mockRejectedValue(
      new Error("price failure"),
    );

    await store.dispatch(fetchCurrentPriceData());

    expect(toastMock.error).toHaveBeenCalledWith(
      "Failed to fetch current price data. Check console for more details",
    );
    expect(store.getState().priceData.currentPriceDataLoading).toBe(false);
    expect(store.getState().priceData.currentPriceDataError).toBeInstanceOf(
      Error,
    );
  });

  test("histo failure toasts exact message and stores error", async () => {
    const base = createBaseState();
    const store = makeStore({
      ...base,
      portfolio: {
        coinmate: {
          loading: false,
          error: null,
          lastUpdated: 1,
          data: { BTC: 1 },
        },
      },
    });
    priceDataServiceMock.fetchOHLCV.mockRejectedValue(
      new Error("histo failure"),
    );

    await store.dispatch(fetchHistoData());

    expect(toastMock.error).toHaveBeenCalledWith(
      "Failed to fetch chart data. Check console for more details",
    );
    expect(store.getState().priceData.histoDataLoading).toBe(false);
    expect(store.getState().priceData.histoDataError).toBeInstanceOf(Error);
  });

  test("histo fetch uses all portfolio symbols regardless of active filter", async () => {
    const base = createBaseState();
    const store = makeStore({
      ...base,
      core: { ...base.core, exchangeFilterId: "coinmate" },
      portfolio: {
        coinmate: {
          loading: false,
          error: null,
          lastUpdated: 1,
          data: { BTC: 1 },
        },
        bitfinex: {
          loading: false,
          error: null,
          lastUpdated: 1,
          data: { LTC: 2 },
        },
      },
    });
    priceDataServiceMock.fetchOHLCV.mockResolvedValue({});

    await store.dispatch(fetchHistoData());

    expect(priceDataServiceMock.fetchOHLCV).toHaveBeenCalledWith({
      timeframe: TF_1M,
      quoteSymbol: "USD",
      baseSymbols: ["BTC", "LTC"],
    });
  });
});
