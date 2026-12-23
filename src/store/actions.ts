import { toast } from "sonner";
import { createDemoPortfolio } from "@/lib/demoData";
import type { ApiCredentials } from "@/lib/types";
import {
  apiKeysSelector,
  clearApiKeys,
  deleteExchangeCredentials,
  setExchangeCredentials,
} from "@/store/modules/apiKeys";
import { isDemoModeSelector, setQuoteCurrency, startDemoMode } from "@/store/modules/core";
import { initExchangesList } from "@/store/modules/exchanges";
import {
  fetchAllPortfolioData,
  fetchPortfolioData,
  replacePortfolio,
} from "@/store/modules/portfolio";
import { fetchCurrentPriceData, fetchHistoData } from "@/store/modules/priceData";
import type { AppThunk } from "@/store/thunk";

/**
 * This module exports a set of global action creators which operate over many
 * store modules.
 */

/**
 * Initialize all app data.
 */
export const fetchInitData = (): AppThunk<Promise<void>> => async (dispatch, getState) => {
  if (isDemoModeSelector(getState())) {
    dispatch(replacePortfolio(createDemoPortfolio()));
    await dispatch(fetchCurrentPriceData());
    await dispatch(fetchHistoData());
    return;
  }
  const hasConfiguredExchanges = Object.keys(apiKeysSelector(getState())).length > 0;
  if (hasConfiguredExchanges) {
    await Promise.all([dispatch(initExchangesList()), dispatch(fetchAllPortfolioData())]);
  }
  await dispatch(fetchCurrentPriceData());
  await dispatch(fetchHistoData());
};

export const startDemo = (): AppThunk<Promise<void>> => async (dispatch) => {
  dispatch(startDemoMode());
  dispatch(clearApiKeys());
  dispatch(replacePortfolio(createDemoPortfolio()));
};

/**
 * Save credentials into store and fetch portfolio data.
 * Only dispatch this action after testing validity of the credentials.
 */
export const saveApiCredentials =
  (creds: Partial<ApiCredentials> | null | undefined): AppThunk<Promise<void>> =>
  async (dispatch) => {
    if (!creds || Object.keys(creds).length === 0) {
      return;
    }
    if (typeof creds.exchangeId !== "string" || creds.exchangeId.length === 0) {
      return;
    }

    dispatch(setExchangeCredentials(creds as ApiCredentials));
    toast.success("Api credentials saved");
    await dispatch(fetchPortfolioData(creds.exchangeId));
    await dispatch(fetchCurrentPriceData());
    await dispatch(fetchHistoData());
  };

/**
 * Change quote currency and refetch price data.
 */
export const changeQuoteCurrency =
  (currency?: string | null): AppThunk<Promise<void>> =>
  async (dispatch) => {
    if (!currency) {
      return;
    }
    dispatch(setQuoteCurrency(currency));
    await dispatch(fetchCurrentPriceData());
    await dispatch(fetchHistoData());
  };

/**
 * Delete exchange api keys and all its portfolio data from store.
 */
export const deleteApiKeys =
  (exchangeId?: string | null): AppThunk<Promise<void>> =>
  async (dispatch) => {
    if (!exchangeId) {
      return;
    }
    dispatch(deleteExchangeCredentials(exchangeId));
    await dispatch(fetchCurrentPriceData());
    void dispatch(fetchHistoData());
    toast.warning("Exchange successfully removed");
  };
