import {
  APP_NAME,
  DEFAULT_QUOTE_SYMBOL,
  TF_1H,
  TF_1D,
  TF_1W,
  TF_1M,
  TF_6M,
  TF_1Y,
  TF_2Y,
  type TimeFrameId,
} from "@/lib/constants";
import type { CurrentPriceData, HistoData, HistoPricePoint } from "@/lib/types";

const PRICE_DATA_BASE_URL = "https://min-api.cryptocompare.com/data/";
const CURRENT_PRICE_URL_SUBPATH = "pricemulti";

const URL_PATH_MINUTE = "histominute";
const URL_PATH_HOUR = "histohour";
const URL_PATH_DAY = "histoday";

const REQUEST_TIMEOUT_MS = 15_000;

export type HistoTimeFrameId = typeof TF_1H | TimeFrameId;

export interface TimeFrameConfig {
  urlPath: string;
  limit: number;
}

/**
 * Definition of url properties for each timeframe
 * urlPath: which time period to use
 * limit: how many periods to fetch
 */
export const timeFrames: Record<HistoTimeFrameId, TimeFrameConfig> = {
  [TF_1H]: {
    urlPath: URL_PATH_MINUTE,
    limit: 60,
  },
  [TF_1D]: {
    urlPath: URL_PATH_MINUTE,
    limit: 1440,
  },
  [TF_1W]: {
    urlPath: URL_PATH_HOUR,
    limit: 168,
  },
  [TF_1M]: {
    urlPath: URL_PATH_HOUR,
    limit: 744,
  },
  [TF_6M]: {
    urlPath: URL_PATH_DAY,
    limit: 180,
  },
  [TF_1Y]: {
    urlPath: URL_PATH_DAY,
    limit: 360,
  },
  [TF_2Y]: {
    urlPath: URL_PATH_DAY,
    limit: 720,
  },
};

export type BaseSymbolsInput = string | readonly (string | readonly string[])[];

export interface FetchOHLCVParams {
  baseSymbols?: string | readonly string[];
  quoteSymbol?: string;
  timeframe?: HistoTimeFrameId;
}

export interface FetchCurrentPriceParams {
  baseSymbols?: string | readonly string[];
  quoteSymbol?: string;
}

type QueryParam = readonly [key: string, value: string | number | undefined];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const serializeQuery = (params: readonly QueryParam[]): string =>
  params
    .filter(
      (entry): entry is readonly [string, string | number] =>
        entry[1] !== undefined && entry[1] !== null,
    )
    .map(([key, value]) => {
      const encoded = encodeURIComponent(String(value)).replace(/%2C/gi, ",");
      return `${encodeURIComponent(key)}=${encoded}`;
    })
    .join("&");

const makePriceApiUrl = (
  path: string,
  params: readonly QueryParam[],
): string => {
  // By the request of cryptocompare as a data provider, we include app name in the request
  const query = serializeQuery([...params, ["extraParam", APP_NAME]]);
  return `${PRICE_DATA_BASE_URL}${path}?${query}`;
};

const getApiError = (payload: unknown): string | null => {
  if (!isRecord(payload)) return null;
  if (
    typeof payload.Response === "string" &&
    payload.Response.toLowerCase() === "error"
  ) {
    return typeof payload.Message === "string" && payload.Message.length > 0
      ? payload.Message
      : "CryptoCompare API error";
  }
  return null;
};

const fetchJson = async (url: string): Promise<unknown> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(
        `Price data request failed with HTTP status ${response.status}`,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error("Failed to parse price data response");
    }

    const apiError = getApiError(payload);
    if (apiError) {
      throw new Error(apiError);
    }

    return payload;
  } finally {
    clearTimeout(timeoutId);
  }
};

const parseHistoDataTimestamp = (
  value: Record<string, unknown>,
): HistoPricePoint => {
  const rawTime = value.time;
  const numericTime = typeof rawTime === "number" ? rawTime : Number(rawTime);
  if (!Number.isFinite(numericTime)) {
    throw new Error("Invalid historical price timestamp");
  }

  return {
    ...value,
    time: numericTime * 1000,
  } as HistoPricePoint;
};

/**
 * Parse histo data api result.
 *
 * Example result object: {Data: [{close:123}, ...]}
 */
const parseHistoDataResult = (
  payload: unknown,
  baseSymbol: string,
): HistoData => {
  const data =
    isRecord(payload) && Array.isArray(payload.Data) ? payload.Data : [];

  const points = data.filter(isRecord).map(parseHistoDataTimestamp);

  return {
    [baseSymbol]: points,
  };
};

/**
 * Parse current price api result.
 *
 * Example result object: {BTC:{USD:2345}, XMR:{USD:45656}, ...}
 */
const parseCurrentPriceResult = (
  payload: unknown,
  quoteSymbol: string,
): CurrentPriceData => {
  if (!isRecord(payload)) {
    throw new Error("Invalid current price response");
  }

  const entries: [string, number][] = [];
  for (const [symbol, quotes] of Object.entries(payload)) {
    if (!isRecord(quotes)) continue;
    const price = quotes[quoteSymbol];
    if (typeof price === "number") {
      entries.push([symbol, price]);
    }
  }

  return Object.fromEntries(entries);
};

const normalizeBaseSymbols = (
  baseSymbols: string | readonly string[] | undefined,
): string[] => {
  const symbols: string[] = [];

  const collect = (value: unknown): void => {
    if (typeof value === "string") {
      if (value.length > 0) symbols.push(value);
    } else if (Array.isArray(value)) {
      for (const item of value) collect(item);
    }
  };

  collect(baseSymbols);
  return symbols;
};

const dedupeSymbols = (symbols: readonly string[]): string[] =>
  Array.from(new Set(symbols));

const getHistoDataForSymbol =
  (urlPath: string, quoteSymbol: string, limit: number) =>
  async (baseSymbol: string): Promise<HistoData> => {
    try {
      const url = makePriceApiUrl(urlPath, [
        ["tsym", quoteSymbol],
        ["limit", limit],
        ["fsym", baseSymbol],
      ]);
      const payload = await fetchJson(url);
      return parseHistoDataResult(payload, baseSymbol);
    } catch {
      return {};
    }
  };

/**
 * Fetch price histo data.
 */
export const fetchOHLCV = async ({
  baseSymbols,
  quoteSymbol,
  timeframe = TF_1M,
}: FetchOHLCVParams): Promise<HistoData> => {
  const effectiveQuoteSymbol = quoteSymbol || DEFAULT_QUOTE_SYMBOL;

  // Turn params into arrays, remove possible duplicities with quoteSymbol
  // (preventing error when fetching bitcoin data while having btc as quote currency)
  const symbols = dedupeSymbols(
    normalizeBaseSymbols(baseSymbols).filter(
      (symbol) => symbol !== effectiveQuoteSymbol && symbol !== quoteSymbol,
    ),
  );

  if (symbols.length === 0) return {};

  const { urlPath, limit } = timeFrames[timeframe] ?? timeFrames[TF_1M];
  const fetchForSymbol = getHistoDataForSymbol(
    urlPath,
    effectiveQuoteSymbol,
    limit,
  );

  const results = await Promise.all(symbols.map(fetchForSymbol));
  const entries: [string, HistoPricePoint[]][] = [];
  for (const result of results) {
    entries.push(...Object.entries(result));
  }
  return Object.fromEntries(entries);
};

/**
 * Fetch current price of selected symbols.
 */
export const fetchCurrentPrice = async ({
  baseSymbols,
  quoteSymbol,
}: FetchCurrentPriceParams): Promise<CurrentPriceData> => {
  const symbols = normalizeBaseSymbols(baseSymbols);
  if (symbols.length === 0) return {};

  const url = makePriceApiUrl(CURRENT_PRICE_URL_SUBPATH, [
    ["fsyms", symbols.join(",")],
    ["tsyms", quoteSymbol],
  ]);
  const payload = await fetchJson(url);
  return parseCurrentPriceResult(payload, quoteSymbol ?? "");
};
