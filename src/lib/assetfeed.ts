/**
 * Optional crowd mood from the AssetFeed market data API
 * (https://assetfeed.com/market-data/api): how all public posts about a coin lean.
 * It is shown next to a holding and is never used in any calculation.
 * It is not a price and not a trading signal.
 */
import { QUOTE_SYMBOL_LIST } from "@/lib/constants";

const API_URL = "https://api.assetfeed.com/api/v2/get_market_index";
const STORAGE_KEY = "assetfeedApiKey";
const DAYS = 7;

/** At most this many coins are looked up, the largest holdings first. */
export const MAX_COINS = 20;

const SKIPPED_SYMBOLS = new Set<string>([
  ...QUOTE_SYMBOL_LIST,
  "USDT",
  "USDC",
  "DAI",
  "BUSD",
  "TUSD",
  "FDUSD",
  "USDP",
  "PYUSD",
  "USDE",
]);

const STOP_MESSAGES: Record<number, string> = {
  401: "AssetFeed did not accept the API key.",
  402: "The AssetFeed key cannot make more requests.",
  403: "The AssetFeed key is not allowed to read this data.",
  429: "AssetFeed request limit reached. Try again later.",
};

export interface CrowdMood {
  label: string;
  asOf: string;
}

/** A problem that makes further requests pointless. */
export class CrowdMoodError extends Error {}

export const canHaveCrowdMood = (symbol: string): boolean =>
  !SKIPPED_SYMBOLS.has(symbol.toUpperCase());

/** Returns null when AssetFeed has no mood for the symbol. */
export async function fetchCrowdMood(
  symbol: string,
  apiKey: string,
  signal?: AbortSignal,
): Promise<CrowdMood | null> {
  const url = new URL(API_URL);
  url.search = new URLSearchParams({
    class: "crypto",
    identifier: symbol,
    days: String(DAYS),
  }).toString();

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
    redirect: "error",
    signal,
  });

  if (response.status === 422) {
    return null;
  }
  if (!response.ok) {
    const stop = STOP_MESSAGES[response.status];
    if (stop) {
      throw new CrowdMoodError(stop);
    }
    throw new Error(`AssetFeed request failed with status ${response.status}`);
  }

  const body = (await response.json()) as {
    data?: { as_of?: unknown; current?: { label?: unknown } | null };
  };
  const label = body.data?.current?.label;
  const asOf = body.data?.as_of;
  if (typeof label !== "string" || typeof asOf !== "string") {
    return null;
  }
  return { label, asOf: asOf.slice(0, 10) };
}

// The key has its own storage entry, so it is never part of a settings export.
const listeners = new Set<() => void>();

export const getAssetFeedKey = (): string => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
};

export const setAssetFeedKey = (value: string): void => {
  try {
    const key = value.trim();
    if (key) {
      window.localStorage.setItem(STORAGE_KEY, key);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures.
  }
  listeners.forEach((listener) => listener());
};

export const subscribeAssetFeedKey = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
