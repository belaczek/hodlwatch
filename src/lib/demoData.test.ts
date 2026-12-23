import { describe, expect, test } from "vite-plus/test";
import { TF_1M, TF_2Y, TIME_FRAME_IDS, type TimeFrameId } from "@/lib/constants";
import {
  buildDemoCurrentPrices,
  buildDemoHistoData,
  createDemoPortfolio,
  DEMO_EXCHANGES,
} from "@/lib/demoData";

const INTERVALS: Record<TimeFrameId, number> = {
  TF_1D: 15 * 60_000,
  TF_1W: 2 * 60 * 60_000,
  TF_1M: 6 * 60 * 60_000,
  TF_6M: 24 * 60 * 60_000,
  TF_1Y: 2 * 24 * 60 * 60_000,
  TF_2Y: 2 * 24 * 60 * 60_000,
};

const POINT_COUNTS: Record<TimeFrameId, number> = {
  TF_1D: 96,
  TF_1W: 84,
  TF_1M: 120,
  TF_6M: 180,
  TF_1Y: 180,
  TF_2Y: 365,
};

describe("createDemoPortfolio", () => {
  test("builds one entry per demo exchange with fresh holdings", () => {
    const portfolio = createDemoPortfolio(123);

    expect(Object.keys(portfolio).sort()).toEqual(["binance", "coinbase", "kraken"]);
    expect(portfolio.binance).toEqual({
      loading: false,
      error: null,
      lastUpdated: 123,
      data: { BTC: 0.85, ETH: 6.2, SOL: 45 },
    });
    expect(portfolio.coinbase.data).toEqual({ BTC: 0.4, ETH: 3.1, LINK: 250 });
    expect(portfolio.kraken.data).toEqual({ BTC: 0.25, SOL: 30, ADA: 5500 });
  });

  test("does not share holding objects between calls", () => {
    const first = createDemoPortfolio(1);
    const second = createDemoPortfolio(2);
    first.binance.data.BTC = 999;

    expect(second.binance.data.BTC).toBe(0.85);
  });

  test("uses demo exchange ids from DEMO_EXCHANGES", () => {
    const ids = DEMO_EXCHANGES.map((exchange) => exchange.id);
    expect(ids).toEqual(["binance", "coinbase", "kraken"]);
  });
});

describe("buildDemoCurrentPrices", () => {
  test("converts base USD prices into the requested quote currency", () => {
    const prices = buildDemoCurrentPrices(["BTC", "ETH", "SOL", "LINK", "ADA"], "EUR");

    expect(prices).toEqual({
      BTC: 87400,
      ETH: 3128,
      SOL: 174.8,
      LINK: 20.24,
      ADA: 0.874,
    });
  });

  test("returns USD prices for the USD quote", () => {
    expect(buildDemoCurrentPrices(["BTC", "ADA"], "USD")).toEqual({
      BTC: 95000,
      ADA: 0.95,
    });
  });

  test("falls back to a price of 1 for unknown symbols", () => {
    expect(buildDemoCurrentPrices(["FOO"], "EUR")).toEqual({ FOO: 0.92 });
  });
});

describe("buildDemoHistoData", () => {
  const SYMBOLS = ["BTC", "ETH", "SOL", "LINK", "ADA"];

  test("is deterministic for a fixed now", () => {
    const now = 1_700_000_000_000;
    const first = buildDemoHistoData({
      baseSymbols: SYMBOLS,
      timeframe: TF_1M,
      quoteSymbol: "USD",
      now,
    });
    const second = buildDemoHistoData({
      baseSymbols: SYMBOLS,
      timeframe: TF_1M,
      quoteSymbol: "USD",
      now,
    });

    expect(second).toEqual(first);
  });

  test.each(TIME_FRAME_IDS as unknown as TimeFrameId[])(
    "produces %s samples with the expected point count plus one",
    (timeframe) => {
      const histo = buildDemoHistoData({
        baseSymbols: ["BTC"],
        timeframe,
        quoteSymbol: "USD",
        now: 1_700_000_000_000,
      });

      expect(histo.BTC.length).toBe(POINT_COUNTS[timeframe] + 1);
    },
  );

  test.each(TIME_FRAME_IDS as unknown as TimeFrameId[])(
    "aligns %s timestamps on the interval grid shared by every symbol",
    (timeframe) => {
      const now = 1_700_000_000_123;
      const histo = buildDemoHistoData({
        baseSymbols: SYMBOLS,
        timeframe,
        quoteSymbol: "USD",
        now,
      });

      const intervalMs = INTERVALS[timeframe];
      const reference = histo.BTC.map((point) => point.time);
      for (const symbol of SYMBOLS) {
        expect(histo[symbol].map((point) => point.time)).toEqual(reference);
      }
      for (const time of reference) {
        expect(time % intervalMs).toBe(0);
      }
      expect(Math.max(...reference)).toBeLessThanOrEqual(now);
    },
  );

  test.each(SYMBOLS)("ends %s at the current demo price for the requested quote", (symbol) => {
    const histo = buildDemoHistoData({
      baseSymbols: [symbol],
      timeframe: TF_1M,
      quoteSymbol: "EUR",
      now: 1_700_000_000_000,
    });
    const current = buildDemoCurrentPrices([symbol], "EUR");

    const series = histo[symbol];
    expect(series[series.length - 1].close).toBe(current[symbol]);
  });

  test.each(SYMBOLS)("keeps every %s sample and field positive", (symbol) => {
    const histo = buildDemoHistoData({
      baseSymbols: [symbol],
      timeframe: TF_2Y,
      quoteSymbol: "USD",
      now: 1_700_000_000_000,
    });

    for (const point of histo[symbol]) {
      const open = point.open ?? 0;
      expect(point.close).toBeGreaterThan(0);
      expect(point.open).toBeGreaterThan(0);
      expect(point.high).toBeGreaterThan(0);
      expect(point.low).toBeGreaterThan(0);
      expect(point.high).toBeGreaterThanOrEqual(Math.min(open, point.close));
      expect(point.low).toBeLessThanOrEqual(Math.max(open, point.close));
      expect(point.volumefrom).toBeGreaterThan(0);
      expect(point.volumeto).toBeGreaterThan(0);
    }
  });

  test("ignores empty and non-string symbols", () => {
    const histo = buildDemoHistoData({
      baseSymbols: ["BTC", ""],
      timeframe: TF_1M,
      quoteSymbol: "USD",
    });

    expect(Object.keys(histo)).toEqual(["BTC"]);
  });
});
