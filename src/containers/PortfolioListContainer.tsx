import { useCallback, useMemo } from "react";
import { createSelector } from "@reduxjs/toolkit";
import { useAssetFeedKey, useCrowdMood } from "@/hooks/useCrowdMood";
import { canHaveCrowdMood, MAX_COINS } from "@/lib/assetfeed";
import { multiply, roundValue } from "@/lib/calcFloat";
import { scrollToTop } from "@/lib/scrollToTop";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  activeExchangeFilterIdSelector,
  activeSymbolFilterSelector,
  isDemoModeSelector,
  quoteSymbolSelector,
  setSymbolFilter,
} from "@/store/modules/core";
import { portfolioSymbolsSelector } from "@/store/modules/portfolio";
import { currentPriceDataSelector } from "@/store/selectors";

export interface PortfolioListContainerProps {
  exchangeFilterName?: string | null;
  exchangeFilter?: string | null;
  symbolFilter?: string | null;
}

interface PortfolioRow {
  name: string;
  amount: number;
  price: number | string | undefined;
  marketValue: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const toFiniteNumber = (value: unknown): number => {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
};

export default function PortfolioListContainer({
  exchangeFilterName,
  exchangeFilter,
  symbolFilter,
}: PortfolioListContainerProps) {
  const dispatch = useAppDispatch();

  const storeExchangeFilter = useAppSelector(activeExchangeFilterIdSelector);
  const storeSymbolFilter = useAppSelector(activeSymbolFilterSelector);
  const quoteSymbol = useAppSelector(quoteSymbolSelector);

  const exchangeId = exchangeFilter !== undefined ? exchangeFilter : (storeExchangeFilter ?? null);
  const symbol = symbolFilter !== undefined ? symbolFilter : (storeSymbolFilter ?? null);

  const symbolsSelector = useMemo(
    () => portfolioSymbolsSelector({ exchangeId, symbol }),
    [exchangeId, symbol],
  );
  const pricesSelector = useMemo(
    () => currentPriceDataSelector({ exchangeId, symbol }),
    [exchangeId, symbol],
  );

  const rowsSelector = useMemo(
    () =>
      createSelector([symbolsSelector, pricesSelector], (symbols, prices) => {
        const symbolsRecord: unknown = symbols;
        if (!isRecord(symbolsRecord)) {
          return [] as PortfolioRow[];
        }
        const pricesRecord: unknown = prices;
        const priceMap = isRecord(pricesRecord) ? pricesRecord : {};

        return Object.keys(symbolsRecord).map((name) => {
          const rawPrice = priceMap[name];
          const price =
            typeof rawPrice === "number" || typeof rawPrice === "string" ? rawPrice : undefined;
          const amount = toFiniteNumber(symbolsRecord[name]);
          return {
            name,
            amount,
            price,
            marketValue: roundValue(multiply(amount, price ?? 0)),
          };
        });
      }),
    [symbolsSelector, pricesSelector],
  );
  const rows = useAppSelector(rowsSelector);

  // Demo mode works offline, so it never asks AssetFeed.
  const isDemo = useAppSelector(isDemoModeSelector);
  const savedKey = useAssetFeedKey();
  const assetFeedKey = isDemo ? "" : savedKey;
  const moodSymbols = [...rows]
    .sort((a, b) => b.marketValue - a.marketValue)
    .map((row) => row.name)
    .filter(canHaveCrowdMood)
    .slice(0, MAX_COINS);
  const { moods, error: moodError } = useCrowdMood(moodSymbols, assetFeedKey);

  const handleSetFilter = useCallback(
    (name: string) => {
      dispatch(setSymbolFilter(name));
      scrollToTop();
    },
    [dispatch],
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="mb-3 text-lg font-semibold text-slate-900">
        portfolio
        {exchangeFilterName ? ` at ${exchangeFilterName}` : ""}
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <tbody>
            <tr className="border-b border-slate-200 text-slate-700">
              <td className="py-2" />
              <th scope="col" className="py-2 text-right font-semibold">
                price
              </th>
              <th scope="col" className="py-2 text-center font-semibold">
                amount / value
              </th>
            </tr>
            {rows.map(({ name, price, amount, marketValue }) => (
              <tr
                key={name}
                className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50"
              >
                <td className="py-3 align-middle">
                  <button
                    type="button"
                    onClick={() => handleSetFilter(name)}
                    className="rounded font-semibold break-keep text-blue-600 hover:text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                  >
                    {name}
                  </button>
                  {assetFeedKey && moods[name] && (
                    <span className="block text-xs text-slate-500">
                      crowd: {moods[name].label} ({moods[name].asOf})
                    </span>
                  )}
                </td>
                <td className="py-3 text-right align-middle whitespace-nowrap text-slate-700">
                  {price} {quoteSymbol}
                </td>
                <td className="py-3 text-center align-middle whitespace-nowrap text-slate-700">
                  {amount}
                  <br />
                  {marketValue} {quoteSymbol}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {assetFeedKey && rows.length > 0 && (
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Crowd mood is the lean of all public posts, from{" "}
          <a
            href="https://assetfeed.com/market-data/api?utm_source=github&utm_medium=pr&utm_campaign=integrations&utm_content=hodlwatch"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-slate-700"
          >
            AssetFeed
          </a>
          . It is not a trading signal.
        </p>
      )}
      {assetFeedKey && moodError && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
          {moodError}
        </p>
      )}
    </section>
  );
}
