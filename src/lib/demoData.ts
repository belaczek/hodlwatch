import { TF_1D, TF_1M, TF_1W, TF_1Y, TF_2Y, TF_6M, type TimeFrameId } from "@/lib/constants";
import type {
  CurrentPriceData,
  ExchangeInfo,
  HistoData,
  HistoPricePoint,
  PortfolioState,
} from "@/lib/types";

interface DemoAccount extends ExchangeInfo {
  holdings: Record<string, number>;
}

const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { id: "binance", name: "Binance", holdings: { BTC: 0.85, ETH: 6.2, SOL: 45 } },
  { id: "coinbase", name: "Coinbase", holdings: { BTC: 0.4, ETH: 3.1, LINK: 250 } },
  { id: "kraken", name: "Kraken", holdings: { BTC: 0.25, SOL: 30, ADA: 5500 } },
];

export const DEMO_EXCHANGES: readonly ExchangeInfo[] = DEMO_ACCOUNTS.map(({ id, name }) => ({
  id,
  name,
}));

const BASE_USD_PRICES: Record<string, number> = {
  BTC: 95000,
  ETH: 3400,
  SOL: 190,
  LINK: 22,
  ADA: 0.95,
};

const QUOTE_RATES_PER_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  CHF: 0.88,
  CZK: 23.1,
};

const roundPrice = (value: number): number => {
  const decimals = value >= 1 ? 2 : 4;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const resolveUsdPrice = (symbol: string): number => {
  const price = BASE_USD_PRICES[symbol];
  return typeof price === "number" && Number.isFinite(price) ? price : 1;
};

const resolveQuoteRate = (quoteSymbol: string): number => {
  const rate = QUOTE_RATES_PER_USD[quoteSymbol];
  return typeof rate === "number" && Number.isFinite(rate) ? rate : 1;
};

const currentPriceForSymbol = (symbol: string, quoteSymbol: string): number =>
  roundPrice(resolveUsdPrice(symbol) * resolveQuoteRate(quoteSymbol));

export const createDemoPortfolio = (now = Date.now()): PortfolioState => {
  const portfolio: PortfolioState = {};
  for (const account of DEMO_ACCOUNTS) {
    portfolio[account.id] = {
      loading: false,
      error: null,
      lastUpdated: now,
      data: { ...account.holdings },
    };
  }
  return portfolio;
};

export const buildDemoCurrentPrices = (
  symbols: readonly string[],
  quoteSymbol: string,
): CurrentPriceData => {
  const result: CurrentPriceData = {};
  for (const symbol of symbols) {
    if (typeof symbol === "string" && symbol.length > 0) {
      result[symbol] = currentPriceForSymbol(symbol, quoteSymbol);
    }
  }
  return result;
};

interface DemoTimeframeConfig {
  points: number;
  intervalMs: number;
}

const TIMEFRAME_CONFIG: Record<TimeFrameId, DemoTimeframeConfig> = {
  [TF_1D]: { points: 96, intervalMs: 15 * 60_000 },
  [TF_1W]: { points: 84, intervalMs: 2 * 60 * 60_000 },
  [TF_1M]: { points: 120, intervalMs: 6 * 60 * 60_000 },
  [TF_6M]: { points: 180, intervalMs: 24 * 60 * 60_000 },
  [TF_1Y]: { points: 180, intervalMs: 2 * 24 * 60 * 60_000 },
  [TF_2Y]: { points: 365, intervalMs: 2 * 24 * 60 * 60_000 },
};

const resolveTimeframeConfig = (timeframe: TimeFrameId): DemoTimeframeConfig =>
  TIMEFRAME_CONFIG[timeframe] ?? TIMEFRAME_CONFIG[TF_1M];

const fnv1a = (value: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

const mulberry32 = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export interface BuildDemoHistoParams {
  baseSymbols: readonly string[];
  timeframe: TimeFrameId;
  quoteSymbol: string;
  now?: number;
}

/**
 * Build a deterministic, smooth, seeded series per symbol and timeframe,
 * normalized so the last close equals the current demo price in the requested
 * quote currency. All symbols share identical timestamps on an interval grid
 * ending at the current boundary.
 */
export const buildDemoHistoData = ({
  baseSymbols,
  timeframe,
  quoteSymbol,
  now = Date.now(),
}: BuildDemoHistoParams): HistoData => {
  const config = resolveTimeframeConfig(timeframe);
  const sampleCount = config.points + 1;

  const endTime = Math.floor(now / config.intervalMs) * config.intervalMs;
  const times: number[] = [];
  for (let i = 0; i < sampleCount; i++) {
    times.push(endTime - (sampleCount - 1 - i) * config.intervalMs);
  }

  const result: HistoData = {};
  for (const symbol of baseSymbols) {
    if (typeof symbol !== "string" || symbol.length === 0) {
      continue;
    }
    result[symbol] = buildSeries({
      symbol,
      timeframe,
      target: currentPriceForSymbol(symbol, quoteSymbol),
      times,
      sampleCount,
    });
  }
  return result;
};

const buildSeries = ({
  symbol,
  timeframe,
  target,
  times,
  sampleCount,
}: {
  symbol: string;
  timeframe: TimeFrameId;
  target: number;
  times: number[];
  sampleCount: number;
}): HistoPricePoint[] => {
  const rng = mulberry32(fnv1a(`${symbol}|${timeframe}`));
  const trendRng = mulberry32(fnv1a(`trend|${symbol}|${timeframe}`));
  const trend = (trendRng() - 0.5) * 0.24;
  const stepVol = 0.008;

  const logRelative: number[] = [];
  let value = 0;
  for (let i = 0; i < sampleCount; i++) {
    value += trend / sampleCount + (rng() * 2 - 1) * stepVol;
    logRelative.push(value);
  }
  const last = logRelative[sampleCount - 1];
  const priceAt = (logValue: number): number => target * Math.exp(logValue - last);

  const points: HistoPricePoint[] = [];
  let prevClose = roundPrice(priceAt(logRelative[0]));
  for (let i = 0; i < sampleCount; i++) {
    const close = i === sampleCount - 1 ? target : roundPrice(priceAt(logRelative[i]));
    const open = i === 0 ? roundPrice(close * (1 + (rng() - 0.5) * 0.002)) : prevClose;
    const high = roundPrice(Math.max(open, close) * (1 + rng() * 0.004));
    const low = roundPrice(Math.min(open, close) * (1 - rng() * 0.004));
    const volumefrom = Math.round(100 + rng() * 900);
    points.push({
      time: times[i],
      close,
      high,
      low,
      open,
      volumefrom,
      volumeto: Math.round(volumefrom * (1 + rng())),
    });
    prevClose = close;
  }
  return points;
};
