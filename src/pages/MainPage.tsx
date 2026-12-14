import { useEffect, useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import AppLayout from "@/components/AppLayout";
import PortfolioStats from "@/components/PortfolioStats";
import ChartContainer from "@/containers/ChartContainer";
import ExchangesListContainer from "@/containers/ExchangesListContainer";
import PortfolioListContainer from "@/containers/PortfolioListContainer";
import { DEFAULT_QUOTE_SYMBOL, TF_1M } from "@/lib/constants";
import { fetchInitData } from "@/store/actions";
import {
  activeExchangeFilterIdSelector,
  activeSymbolFilterSelector,
  appStateSelector,
  isDemoModeSelector,
  quoteSymbolSelector,
  resetApp,
} from "@/store/modules/core";
import { activeTimeFrameSelector, currentPriceDataStateSelector } from "@/store/modules/priceData";
import {
  activeExchangeFilterSelector,
  marketValueSelector,
  portfolioPerformanceSelector,
  savedExchangesListSelector,
} from "@/store/selectors";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

export default function MainPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const appIsInitialized = useAppSelector(appStateSelector);
  const isDemo = useAppSelector(isDemoModeSelector);
  const exchangeFilterId = useAppSelector(activeExchangeFilterIdSelector);
  const symbolFilterId = useAppSelector(activeSymbolFilterSelector);
  const quoteSymbol = useAppSelector(quoteSymbolSelector) ?? DEFAULT_QUOTE_SYMBOL;
  const activeTimeFrame = useAppSelector(activeTimeFrameSelector) ?? TF_1M;
  const currentPriceData = useAppSelector(currentPriceDataStateSelector);
  const filterExchange = useAppSelector(activeExchangeFilterSelector);
  const savedExchanges = useAppSelector(savedExchangesListSelector);

  const selectMarketValue = useMemo(
    () =>
      marketValueSelector({
        exchangeId: exchangeFilterId,
        symbol: symbolFilterId,
      }),
    [exchangeFilterId, symbolFilterId],
  );

  const selectPortfolioPerformance = useMemo(
    () =>
      portfolioPerformanceSelector({
        exchangeId: exchangeFilterId,
        symbol: symbolFilterId,
      }),
    [exchangeFilterId, symbolFilterId],
  );

  const marketValue = useAppSelector(selectMarketValue);
  const portfolioPerformance = useAppSelector(selectPortfolioPerformance);

  useEffect(() => {
    if (!appIsInitialized) {
      void navigate({ to: "/", replace: true });
      return;
    }
    void dispatch(fetchInitData()).catch(() => {
      toast.error("Failed to initialize app data. Check your connection and reload.");
    });
  }, [appIsInitialized, navigate, dispatch]);

  if (!appIsInitialized) {
    return null;
  }

  const exchangeFilterName = filterExchange?.name ?? null;
  const symbolFilterPrice = symbolFilterId ? currentPriceData?.[symbolFilterId] : undefined;
  const appIsNotEmpty = savedExchanges.length > 0;

  return (
    <AppLayout>
      {isDemo && (
        <div className="border-b border-amber-200 bg-amber-50">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
            <p className="text-sm text-amber-800">
              <span className="font-semibold">Demo data</span>
              <span className="text-amber-700">
                {" "}
                uses sample exchanges, holdings and simulated prices.
              </span>
            </p>
            <button
              type="button"
              onClick={() => dispatch(resetApp())}
              className="rounded-md border border-amber-300 px-2.5 py-1 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
            >
              exit demo
            </button>
          </div>
        </div>
      )}
      {appIsNotEmpty ? (
        <>
          <section className="px-4 pt-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl">
              <PortfolioStats
                marketValue={marketValue}
                quoteSymbol={quoteSymbol}
                exchangeFilterName={exchangeFilterName}
                symbolFilter={symbolFilterId}
                symbolCurrentPrice={symbolFilterPrice}
                activeTimeFrame={activeTimeFrame}
                portfolioPerformance={portfolioPerformance}
              />
            </div>
          </section>

          <ChartContainer
            exchangeFilter={exchangeFilterId}
            symbolFilter={symbolFilterId}
            activeTimeFrame={activeTimeFrame}
          />

          <section className="px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl">
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <PortfolioListContainer
                  exchangeFilterName={exchangeFilterName}
                  exchangeFilter={exchangeFilterId}
                  symbolFilter={symbolFilterId}
                />
                <ExchangesListContainer />
              </div>
            </div>
          </section>
        </>
      ) : (
        <section className="px-4 py-8 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl">
            <ExchangesListContainer />
          </div>
        </section>
      )}
    </AppLayout>
  );
}
