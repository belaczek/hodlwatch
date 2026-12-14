import { useCallback, useEffect, useRef, useState } from "react";
import { createSelector } from "@reduxjs/toolkit";
import { toast } from "sonner";
import Spinner from "@/components/Spinner";
import { multiply, roundValue, sum } from "@/lib/calcFloat";
import { scrollToTop } from "@/lib/scrollToTop";
import ExchangeApiForm from "@/containers/ExchangeApiForm";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { fetchInitData } from "@/store/actions";
import { isDemoModeSelector, quoteSymbolSelector, setExchangeFilter } from "@/store/modules/core";
import { portfolioStateSelector } from "@/store/modules/portfolio";
import { exchangesListSelector } from "@/store/modules/exchanges";
import { initExchangesList } from "@/store/modules/exchanges";
import { currentPriceDataStateSelector } from "@/store/modules/priceData";
import { savedExchangesListSelector } from "@/store/selectors";

interface ExchangeRow {
  id?: string;
  name?: string;
  marketValue: number;
  portfolioError: unknown;
  portfolioLoading: boolean;
}

const selectExchangeRows = createSelector(
  [savedExchangesListSelector, portfolioStateSelector, currentPriceDataStateSelector],
  (savedExchanges, portfolio, currentPrices): ExchangeRow[] =>
    savedExchanges.map((item) => {
      const id = typeof item.id === "string" ? item.id : undefined;
      const name = typeof item.name === "string" ? item.name : undefined;
      const portfolioData = id ? portfolio[id] : undefined;
      const marketValue = roundValue(
        Object.entries(portfolioData?.data ?? {}).reduce(
          (total, [symbol, amount]) => sum(total, multiply(amount, currentPrices[symbol] ?? 0)),
          0,
        ),
      );

      return {
        id,
        name,
        marketValue,
        portfolioError: portfolioData?.error ?? null,
        portfolioLoading: Boolean(portfolioData?.loading),
      };
    }),
);

export default function ExchangesListContainer() {
  const dispatch = useAppDispatch();
  const quoteSymbol = useAppSelector(quoteSymbolSelector);
  const isDemo = useAppSelector(isDemoModeSelector);

  const [showExchangeForm, setShowExchangeForm] = useState(false);
  const [editExchangeId, setEditExchangeId] = useState<string | null>(null);
  const exchangesList = useAppSelector(exchangesListSelector);
  const requestedExchangeListRef = useRef(false);

  useEffect(() => {
    if (showExchangeForm && exchangesList.length === 0 && !requestedExchangeListRef.current) {
      requestedExchangeListRef.current = true;
      void dispatch(initExchangesList()).catch(() => {
        requestedExchangeListRef.current = false;
        toast.error("Failed to load exchange list. Check your connection and reopen the form.");
      });
    }
  }, [showExchangeForm, exchangesList.length, dispatch]);

  const exchanges = useAppSelector(selectExchangeRows);
  const appIsNotEmpty = exchanges.length > 0;

  const handleFormCancel = useCallback(() => {
    setShowExchangeForm(false);
    setEditExchangeId(null);
  }, []);

  const handleFormSuccess = useCallback(() => {
    setShowExchangeForm(false);
    setEditExchangeId(null);
  }, []);

  const handleOpenExchangeForm = useCallback(
    (id?: string) => {
      if (isDemo) {
        return;
      }
      setEditExchangeId(id ?? null);
      setShowExchangeForm(true);
    },
    [isDemo],
  );

  const handleSetFilter = useCallback(
    (id: string) => {
      dispatch(setExchangeFilter(id));
      scrollToTop();
    },
    [dispatch],
  );

  const handleRefresh = useCallback(() => {
    void dispatch(fetchInitData()).catch(() => {
      toast.error("Failed to refresh data. Check your connection and try again.");
    });
  }, [dispatch]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      {appIsNotEmpty && (
        <div className="mb-3 flex items-center gap-3">
          <h2 className="text-lg font-semibold text-slate-900">exchanges</h2>
          {!isDemo && (
            <button
              type="button"
              onClick={handleRefresh}
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              refresh
            </button>
          )}
        </div>
      )}

      {isDemo && (
        <p className="mb-3 text-sm text-slate-500">
          demo exchanges are sample data and are read-only
        </p>
      )}

      {showExchangeForm && (
        <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <ExchangeApiForm
            key={editExchangeId ?? "new"}
            editExchangeId={editExchangeId}
            onCancel={handleFormCancel}
            onSuccess={handleFormSuccess}
          />
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <tbody>
            {appIsNotEmpty && (
              <>
                <tr className="border-b border-slate-200 text-slate-700">
                  <td className="py-2" />
                  <th scope="col" className="py-2 text-right font-semibold">
                    market value
                  </th>
                  {!isDemo && <td className="py-2" />}
                </tr>
                {exchanges.map((exchange, index) => (
                  <tr
                    key={exchange.id ?? index}
                    className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50"
                  >
                    <td className="py-3 align-middle">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => exchange.id && handleSetFilter(exchange.id)}
                          className="rounded text-base font-semibold text-blue-600 hover:text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                        >
                          {exchange.name}
                        </button>
                        {exchange.portfolioLoading && <Spinner />}
                      </div>
                      {exchange.portfolioError ? (
                        <p className="mt-1 text-sm text-red-600">failed to fetch portfolio data</p>
                      ) : null}
                    </td>
                    <td className="py-3 text-right align-middle whitespace-nowrap text-slate-700">
                      <span>
                        {exchange.marketValue} {quoteSymbol}
                      </span>
                    </td>
                    {!isDemo && (
                      <td className="py-3 text-center align-middle">
                        <button
                          type="button"
                          onClick={() => handleOpenExchangeForm(exchange.id)}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                        >
                          edit
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </>
            )}
            {!isDemo && (
              <tr>
                <td className="pt-3 text-center" colSpan={3}>
                  {!showExchangeForm && (
                    <button
                      type="button"
                      onClick={() => handleOpenExchangeForm()}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                      add exchange
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
