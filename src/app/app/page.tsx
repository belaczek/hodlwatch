"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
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
  quoteSymbolSelector,
} from "@/store/modules/core";
import { apiKeysSelector } from "@/store/modules/apiKeys";
import {
  activeTimeFrameSelector,
  currentPriceDataStateSelector,
} from "@/store/modules/priceData";
import {
  activeExchangeFilterSelector,
  marketValueSelector,
  portfolioPerformanceSelector,
} from "@/store/selectors";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

export default function MainPage() {
  const dispatch = useAppDispatch();
  const router = useRouter();

  const appIsInitialized = useAppSelector(appStateSelector);
  const exchangeFilterId = useAppSelector(activeExchangeFilterIdSelector);
  const symbolFilterId = useAppSelector(activeSymbolFilterSelector);
  const quoteSymbol =
    useAppSelector(quoteSymbolSelector) ?? DEFAULT_QUOTE_SYMBOL;
  const activeTimeFrame = useAppSelector(activeTimeFrameSelector) ?? TF_1M;
  const currentPriceData = useAppSelector(currentPriceDataStateSelector);
  const filterExchange = useAppSelector(activeExchangeFilterSelector);
  const exchanges = useAppSelector(apiKeysSelector);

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
      router.replace("/");
      return;
    }
    void dispatch(fetchInitData()).catch(() => {
      toast.error(
        "Failed to initialize app data. Check your connection and reload.",
      );
    });
  }, [appIsInitialized, dispatch, router]);

  if (!appIsInitialized) {
    return null;
  }

  const exchangeFilterName = filterExchange?.name ?? null;
  const symbolFilterPrice = symbolFilterId
    ? currentPriceData?.[symbolFilterId]
    : undefined;
  const appIsNotEmpty = Object.keys(exchanges ?? {}).length > 0;

  return (
    <AppLayout>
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
