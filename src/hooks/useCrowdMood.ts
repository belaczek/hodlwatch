import { useEffect, useState, useSyncExternalStore } from "react";
import {
  CrowdMoodError,
  fetchCrowdMood,
  getAssetFeedKey,
  subscribeAssetFeedKey,
  type CrowdMood,
} from "@/lib/assetfeed";

// Answers are kept for the browser session, so changing a filter does not ask again.
const cache = new Map<string, CrowdMood | null>();

export const clearCrowdMoodCache = (): void => cache.clear();

export const useAssetFeedKey = (): string =>
  useSyncExternalStore(subscribeAssetFeedKey, getAssetFeedKey);

export interface CrowdMoodResult {
  moods: Record<string, CrowdMood>;
  error: string | null;
}

/** Without a key or without symbols nothing is requested. */
export function useCrowdMood(symbols: string[], apiKey: string): CrowdMoodResult {
  const [result, setResult] = useState<CrowdMoodResult>({ moods: {}, error: null });
  const symbolList = symbols.join(",");

  useEffect(() => {
    const wanted = apiKey && symbolList ? symbolList.split(",") : [];
    const controller = new AbortController();
    const moods: Record<string, CrowdMood> = {};

    const load = async () => {
      let error: string | null = null;
      for (const symbol of wanted) {
        const cacheKey = `${apiKey}:${symbol}`;
        let mood = cache.get(cacheKey);
        if (mood === undefined) {
          try {
            mood = await fetchCrowdMood(symbol, apiKey, controller.signal);
            cache.set(cacheKey, mood);
          } catch (cause) {
            if (controller.signal.aborted) {
              return;
            }
            if (cause instanceof CrowdMoodError) {
              error = cause.message;
              break;
            }
            error = "Could not load the crowd mood from AssetFeed.";
            continue;
          }
        }
        if (controller.signal.aborted) {
          return;
        }
        if (mood) {
          moods[symbol] = mood;
          setResult({ moods: { ...moods }, error });
        }
      }
      setResult({ moods, error });
    };

    void load();
    return () => controller.abort();
  }, [apiKey, symbolList]);

  return result;
}
