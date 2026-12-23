import { createSelector } from "@reduxjs/toolkit";
import { absoluteChange, multiply, percentageChange, roundValue, sum } from "@/lib/calcFloat";
import { DEMO_EXCHANGES } from "@/lib/demoData";
import type {
  CurrentPriceData,
  ExchangeInfo,
  HistoData,
  HistoPricePoint,
  RootState,
} from "@/lib/types";
import { apiKeysSelector } from "@/store/modules/apiKeys";
import { activeExchangeFilterIdSelector, dataModeSelector } from "@/store/modules/core";
import { exchangesListSelector } from "@/store/modules/exchanges";
import { portfolioSymbolsSelector } from "@/store/modules/portfolio";
import { currentPriceDataStateSelector, histoDataStateSelector } from "@/store/modules/priceData";

type SymbolAmounts = Record<string, number>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const calculateTotalValue = (
  prices: Record<string, number | undefined> | undefined,
  symbols: SymbolAmounts | undefined,
): number => {
  if (!prices || !symbols) {
    return 0;
  }
  const priceKeys = Object.keys(prices);
  const symbolKeys = Object.keys(symbols);
  if (priceKeys.length === 0 || symbolKeys.length === 0) {
    return 0;
  }
  let total = 0;
  for (const key of symbolKeys) {
    const amount = Object.prototype.hasOwnProperty.call(symbols, key) ? (symbols[key] ?? 0) : 0;
    const price = Object.prototype.hasOwnProperty.call(prices, key) ? (prices[key] ?? 0) : 0;
    total = sum(total, multiply(amount, price));
  }
  return total;
};

const getHistoPoint = (
  histoData: HistoData,
  key: string,
  index: number,
): HistoPricePoint | undefined => {
  const series = Object.prototype.hasOwnProperty.call(histoData, key) ? histoData[key] : undefined;
  if (!Array.isArray(series)) {
    return undefined;
  }
  return series[index];
};

const mergeHistoData = (
  histoData: HistoData = {},
  index = 0,
  priceTransform?: (price: number | undefined, key: string) => number,
): Record<string, number | undefined> & { time?: number } => {
  const transform =
    typeof priceTransform === "function"
      ? priceTransform
      : (price: number | undefined) => price ?? 0;
  const result: Record<string, number | undefined> & { time?: number } = {};
  for (const key of Object.keys(histoData)) {
    const timeRecord = getHistoPoint(histoData, key, index);
    const close = timeRecord?.close;
    const transformed = transform(close, key);
    result[key] = transformed;
    if (!result.time && timeRecord?.time) {
      result.time = timeRecord.time;
    }
  }
  return result;
};

const mergeAllHistoData = (
  histoData: HistoData,
  priceTransform: (price: number | undefined, key: string) => number,
) => {
  const dataKeys = Object.keys(histoData);
  const firstKey = dataKeys[0];
  const historyLength = firstKey ? histoData[firstKey] : [];
  if (!Array.isArray(historyLength)) {
    return [];
  }
  return historyLength.map((_, index) => mergeHistoData(histoData, index, priceTransform));
};

/**
 * Get list of connected exchanges.
 */
export const savedExchangesListSelector = createSelector(
  [exchangesListSelector, apiKeysSelector, dataModeSelector],
  (exchanges, apiKeys, mode): ExchangeInfo[] => {
    if (mode === "demo") {
      return DEMO_EXCHANGES.map((exchange) => ({ ...exchange }));
    }
    return Object.values(apiKeys).map(({ exchangeId }) => {
      const exchange = exchanges.find((item) => item.id === exchangeId);
      return exchange ? { ...exchange } : { id: exchangeId, name: exchangeId };
    });
  },
);

/**
 * Get list of all unused exchanges.
 */
export const unusedExchangesListSelector = createSelector(
  [exchangesListSelector, apiKeysSelector, dataModeSelector],
  (exchanges, apiKeys, mode): ExchangeInfo[] => {
    if (mode === "demo") {
      return [];
    }
    return exchanges.filter(({ id }) => {
      if (!Object.prototype.hasOwnProperty.call(apiKeys, id)) {
        return true;
      }
      const credentials = apiKeys[id];
      if (credentials === undefined || credentials === null) {
        return true;
      }
      return isRecord(credentials) && Object.keys(credentials).length === 0;
    });
  },
);

/**
 * Get detail of an exchange used for filtering.
 */
export const activeExchangeFilterSelector = (state: RootState): ExchangeInfo | undefined => {
  const exchangeId = activeExchangeFilterIdSelector(state);
  if (!exchangeId) {
    return undefined;
  }
  return savedExchangesListSelector(state).find((exchange) => exchange.id === exchangeId);
};

/**
 * Select histo price data.
 */
export const histoDataSelector = ({
  exchangeId = null,
  symbol = null,
}: {
  exchangeId?: string | null;
  symbol?: string | null;
} = {}) =>
  createSelector(
    portfolioSymbolsSelector({ exchangeId, symbol }),
    histoDataStateSelector,
    (symbols, priceData) => {
      const result: HistoData = {};
      for (const key of Object.keys(symbols)) {
        if (Object.prototype.hasOwnProperty.call(priceData, key)) {
          result[key] = priceData[key];
        }
      }
      return result;
    },
  );

/**
 * Select current price data.
 */
export const currentPriceDataSelector = ({
  exchangeId = null,
  symbol = null,
}: {
  exchangeId?: string | null;
  symbol?: string | null;
} = {}) =>
  createSelector(
    portfolioSymbolsSelector({ exchangeId, symbol }),
    currentPriceDataStateSelector,
    (symbols, priceData) => {
      const result: CurrentPriceData = {};
      for (const key of Object.keys(symbols)) {
        if (
          Object.prototype.hasOwnProperty.call(priceData, key) &&
          typeof priceData[key] === "number"
        ) {
          result[key] = priceData[key];
        }
      }
      return result;
    },
  );

const parseHistoDataToChartData = (histoPrices: HistoData, symbols: SymbolAmounts) => {
  if (Object.keys(histoPrices).length === 0) {
    return undefined;
  }
  if (Object.keys(symbols).length === 0) {
    return undefined;
  }

  return mergeAllHistoData(histoPrices, (price, key) => {
    const amount = Object.prototype.hasOwnProperty.call(symbols, key) ? (symbols[key] ?? 0) : 0;
    const marketValue = multiply(price ?? 0, amount);
    return roundValue(marketValue);
  });
};

/**
 * Select histoData by provided filter, calculate market values and parse it
 * into chart data structure.
 */
export const chartDataMarketValueSelector = ({
  exchangeId = null,
  symbol = null,
}: {
  exchangeId?: string | null;
  symbol?: string | null;
} = {}) =>
  createSelector(
    histoDataSelector({ exchangeId, symbol }),
    portfolioSymbolsSelector({ exchangeId, symbol }),
    parseHistoDataToChartData,
  );

/**
 * Select total market value.
 */
export const marketValueSelector = ({
  exchangeId = null,
  symbol = null,
}: {
  exchangeId?: string | null;
  symbol?: string | null;
} = {}) =>
  createSelector(
    currentPriceDataSelector({ exchangeId, symbol }),
    portfolioSymbolsSelector({ exchangeId, symbol }),
    calculateTotalValue,
  );

/**
 * Get performance for target filtered symbols.
 */
export const portfolioPerformanceSelector = ({
  exchangeId = null,
  symbol = null,
}: {
  exchangeId?: string | null;
  symbol?: string | null;
} = {}) =>
  createSelector(
    currentPriceDataSelector({ exchangeId, symbol }),
    histoDataSelector({ exchangeId, symbol }),
    portfolioSymbolsSelector({ exchangeId, symbol }),
    (currentPriceData, histoData, symbolAmounts) => {
      const histoPrices = mergeHistoData(histoData, 0);

      const histoTotalValue = calculateTotalValue(histoPrices, symbolAmounts);
      const currentTotalValue = calculateTotalValue(currentPriceData, symbolAmounts);

      return {
        absolute: absoluteChange(histoTotalValue, currentTotalValue),
        relative: percentageChange(histoTotalValue, currentTotalValue),
      };
    },
  );

const selectors = {
  savedExchangesListSelector,
  unusedExchangesListSelector,
  activeExchangeFilterSelector,
  histoDataSelector,
  currentPriceDataSelector,
  marketValueSelector,
  chartDataMarketValueSelector,
  portfolioPerformanceSelector,
};

export default selectors;
