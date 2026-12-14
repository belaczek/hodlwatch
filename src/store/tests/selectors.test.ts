import { describe, expect, test } from "vite-plus/test";
import { DEFAULT_PROXY_URL, DEFAULT_QUOTE_SYMBOL, TF_1M } from "@/lib/constants";
import { DEMO_EXCHANGES } from "@/lib/demoData";
import type { RootState } from "@/lib/types";
import {
  activeExchangeFilterSelector,
  chartDataMarketValueSelector,
  currentPriceDataSelector,
  histoDataSelector,
  marketValueSelector,
  portfolioPerformanceSelector,
  savedExchangesListSelector,
  unusedExchangesListSelector,
} from "@/store/selectors";

const testState: RootState = {
  core: {
    init: false,
    serviceWorkerUpdated: false,
    mode: "live",
    exchangeFilterId: null,
    symbolFilterId: null,
    quoteSymbol: DEFAULT_QUOTE_SYMBOL,
  },
  modals: {
    modalType: "SETTINGS_MODAL",
    props: {
      a: "b",
    },
  },
  priceData: {
    histoDataLoading: false,
    histoDataError: false,
    histoDataLastUpdated: null,
    histoData: {
      BTC: [
        {
          time: 1,
          close: 99,
          high: 110,
          low: 90,
          open: 99,
          volumeFrom: 100,
          volumeTo: 200,
        },
        {
          time: 2,
          close: 200,
          high: 250,
          low: 90,
          open: 100,
          volumeFrom: 200,
          volumeTo: 300,
        },
      ],
      LTC: [
        {
          time: 1,
          high: 110,
          low: 20,
          close: 30,
          open: 99,
          volumeFrom: 100,
          volumeTo: 200,
        },
        {
          time: 2,
          close: 200,
          high: 250,
          low: 90,
          open: 100,
          volumeFrom: 200,
          volumeTo: 300,
        },
      ],
      XMR: [
        {
          time: 1,
          high: 110,
          low: 90,
          close: 100,
          open: 99,
          volumeFrom: 100,
          volumeTo: 200,
        },
        {
          time: 2,
          close: 200,
          high: 250,
          low: 90,
          open: 100,
          volumeFrom: 200,
          volumeTo: 300,
        },
      ],
    },
    timeframe: TF_1M,

    currentPriceDataLoading: false,
    currentPriceDataError: false,
    currentPriceDataLastUpdated: null,
    currentPriceData: {
      BTC: 100,
      LTC: 50,
      XMR: 51,
    },
  },
  portfolio: {
    coinmate: {
      error: null,
      loading: false,
      lastUpdated: null,
      data: {
        BTC: 1,
        LTC: 2,
      },
    },
    bitfinex: {
      error: null,
      loading: false,
      lastUpdated: null,
      data: {
        BTC: 0.05,
      },
    },
  },
  exchanges: {
    lastUpdated: null,
    loading: false,
    error: "testerror",
    data: [
      { name: "CoinMate", id: "coinmate" },
      { name: "Bittrex", id: "bittrex" },
      { name: "Bitfinex", id: "bitfinex" },
    ],
  },
  apiKeys: {
    useGlobalApiProxy: true,
    globalProxyUrl: DEFAULT_PROXY_URL,
    data: {
      bittrex: {
        apiKey: "1234",
        exchangeId: "bittrex",
      },
      coinmate: {
        apiKey: "12345",
        exchangeId: "coinmate",
        proxy: "proxy",
      },
    },
  },
};

describe("global selectors", () => {
  test("should get list of connected exchanges", () => {
    const res = savedExchangesListSelector(testState);
    expect(res).toEqual([
      { name: "Bittrex", id: "bittrex" },
      { name: "CoinMate", id: "coinmate" },
    ]);
  });

  test("should get list of unused exchanges", () => {
    const res = unusedExchangesListSelector(testState);
    expect(res).toEqual([{ name: "Bitfinex", id: "bitfinex" }]);
  });

  test("should get active filtering exchange", () => {
    const res = activeExchangeFilterSelector(testState);
    expect(res).toBeFalsy();
  });

  test("should get active filtering exchange when filter set", () => {
    const state: RootState = {
      ...testState,
      core: { ...testState.core, exchangeFilterId: "coinmate" },
    };
    const res = activeExchangeFilterSelector(state);
    expect(res).toEqual({ name: "CoinMate", id: "coinmate" });
  });

  // histo data

  test("should get all histo data for all holded symbols", () => {
    const res = histoDataSelector()(testState);
    const { XMR, ...expected } = testState.priceData.histoData;
    expect(XMR).toBeDefined();
    expect(res).toEqual(expected);
  });

  test("should get histo data of target symbol", () => {
    const res = histoDataSelector({ symbol: "BTC" })(testState);
    expect(res).toEqual({ BTC: testState.priceData.histoData.BTC });
  });

  test("should get histo data of target connected exchange", () => {
    const res = histoDataSelector({ exchangeId: "coinmate" })(testState);
    const { XMR, ...expected } = testState.priceData.histoData;
    expect(XMR).toBeDefined();
    expect(res).toEqual(expected);
  });

  test("should not get histo data of falsy exchange", () => {
    const res = histoDataSelector({ exchangeId: "bla" })(testState);
    expect(res).toEqual({});
  });

  test("should not get histo data of falsy symbol", () => {
    const res = histoDataSelector({ symbol: "ble" })(testState);
    expect(res).toEqual({});
  });

  // current price data

  test("should get all current price data for all holded symbols", () => {
    const res = currentPriceDataSelector()(testState);
    const { XMR, ...expected } = testState.priceData.currentPriceData;
    expect(XMR).toBeDefined();
    expect(res).toEqual(expected);
  });

  test("should get current price data of target symbol", () => {
    const res = currentPriceDataSelector({ symbol: "BTC" })(testState);
    expect(res).toEqual({ BTC: testState.priceData.currentPriceData.BTC });
  });

  test("should get current price data of target connected exchange", () => {
    const res = currentPriceDataSelector({ exchangeId: "coinmate" })(testState);
    const { XMR, ...expected } = testState.priceData.currentPriceData;
    expect(XMR).toBeDefined();
    expect(res).toEqual(expected);
  });

  test("should not get current price data of falsy exchange", () => {
    const res = currentPriceDataSelector({ exchangeId: "bla" })(testState);
    expect(res).toEqual({});
  });

  test("should not get current price data of falsy symbol", () => {
    const res = currentPriceDataSelector({ symbol: "ble" })(testState);
    expect(res).toEqual({});
  });

  // market value

  test("should select total market value of portfolio", () => {
    const res = marketValueSelector()(testState);
    expect(res).toEqual(205);
  });

  test("should select total market value of target symbol", () => {
    const res = marketValueSelector({ symbol: "LTC" })(testState);
    expect(res).toEqual(100);
  });

  test("should select total market value of target exchange account", () => {
    const res = marketValueSelector({ exchangeId: "coinmate" })(testState);
    expect(res).toEqual(200);
  });

  // portfolio performance

  test("should select performance of portfolio", () => {
    const res = portfolioPerformanceSelector()(testState);
    expect(res).toEqual({ absolute: 41.05, relative: 25.04 });
  });

  test("should select performance of target symbol", () => {
    const res = portfolioPerformanceSelector({ symbol: "LTC" })(testState);
    expect(res).toEqual({ absolute: 40, relative: 66.67 });
  });

  test("should select performance of target exchange account", () => {
    const res = portfolioPerformanceSelector({ exchangeId: "coinmate" })(testState);
    expect(res).toEqual({ absolute: 41, relative: 25.79 });
  });

  // chart data

  test("should build rounded chart data market values", () => {
    const res = chartDataMarketValueSelector()(testState);
    expect(res).toEqual([
      { BTC: 103.95, LTC: 60, time: 1 },
      { BTC: 210, LTC: 400, time: 2 },
    ]);
  });

  test("should return undefined chart data when histo data is empty", () => {
    const emptyHistoState: RootState = {
      ...testState,
      priceData: { ...testState.priceData, histoData: {} },
    };
    expect(chartDataMarketValueSelector()(emptyHistoState)).toBeUndefined();
  });
});

describe("demo mode selectors", () => {
  const demoState: RootState = {
    ...testState,
    core: { ...testState.core, mode: "demo", exchangeFilterId: "binance" },
  };

  test("savedExchangesListSelector returns copies of demo exchanges", () => {
    const res = savedExchangesListSelector(demoState);
    expect(res).toEqual([
      { id: "binance", name: "Binance" },
      { id: "coinbase", name: "Coinbase" },
      { id: "kraken", name: "Kraken" },
    ]);
    expect(res).not.toBe(DEMO_EXCHANGES);
    expect(res[0]).not.toBe(DEMO_EXCHANGES[0]);
  });

  test("unusedExchangesListSelector is empty in demo mode", () => {
    expect(unusedExchangesListSelector(demoState)).toEqual([]);
  });

  test("activeExchangeFilterSelector resolves the demo exchange name", () => {
    expect(activeExchangeFilterSelector(demoState)).toEqual({
      id: "binance",
      name: "Binance",
    });
  });
});
