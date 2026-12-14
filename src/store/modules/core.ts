import { createAction, createSlice } from "@reduxjs/toolkit";
import {
  DEFAULT_QUOTE_SYMBOL,
  QUOTE_SYMBOL_LIST,
  type DataMode,
  type QuoteSymbol,
} from "@/lib/constants";
import { getInitializedCoreState, INITIAL_CORE_STATE } from "@/lib/coreDefaults";
import { clearStorage } from "@/lib/localStorage";
import { suspendPersistence } from "@/lib/persistence";
import type { RootState } from "@/lib/types";
import type { AppThunk } from "@/store/thunk";

export { getInitializedCoreState, INITIAL_CORE_STATE };

const initApp = createAction("INIT_APP");
const updateServiceWorkerAction = createAction("UPDATE_SERVICE_WORKER");
const setExchangeFilterAction = createAction<string | null | undefined>("SET_EXCHANGE_FILTER");
const setSymbolFilterAction = createAction<string | null | undefined>("SET_SYMBOL_FILTER");
const setQuoteCurrencyAction = createAction<QuoteSymbol>("SET_QUOTE_CURRENCY");
const startDemoAction = createAction("START_DEMO");

const coreSlice = createSlice({
  name: "core",
  initialState: INITIAL_CORE_STATE,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(initApp, (state) => {
        state.init = true;
      })
      .addCase(updateServiceWorkerAction, (state) => {
        state.serviceWorkerUpdated = true;
      })
      .addCase(startDemoAction, (state) => {
        state.init = true;
        state.mode = "demo";
        state.exchangeFilterId = null;
        state.symbolFilterId = null;
      })
      .addCase(setExchangeFilterAction, (state, action) => {
        // Only one type of filter is allowed at a time.
        state.exchangeFilterId = action.payload ?? null;
        state.symbolFilterId = null;
      })
      .addCase(setSymbolFilterAction, (state, action) => {
        state.symbolFilterId = action.payload ?? null;
        state.exchangeFilterId = null;
      })
      .addCase(setQuoteCurrencyAction, (state, action) => {
        if (action.payload !== undefined) {
          state.quoteSymbol = action.payload;
        }
      });
  },
});

export default coreSlice.reducer;

const isQuoteSymbol = (value: unknown): value is QuoteSymbol =>
  typeof value === "string" && (QUOTE_SYMBOL_LIST as readonly string[]).includes(value);

export const setAppInitialized = initApp;
export const updateServiceWorker = updateServiceWorkerAction;
export const startDemoMode = startDemoAction;

export const resetApp = (): AppThunk<void> => () => {
  suspendPersistence();
  clearStorage();
  if (typeof window !== "undefined") {
    window.location.reload();
  }
};

export const setExchangeFilter = (exchangeId?: string | null) =>
  setExchangeFilterAction(exchangeId);

export const setSymbolFilter = (symbol?: string | null) => setSymbolFilterAction(symbol);

export const resetFilters = (): AppThunk<void> => (dispatch) => {
  dispatch(setSymbolFilter());
  dispatch(setExchangeFilter());
};

export const setQuoteCurrency = (currency?: string | null) =>
  setQuoteCurrencyAction(isQuoteSymbol(currency) ? currency : DEFAULT_QUOTE_SYMBOL);

export const activeFilterSelector = (state: Partial<Pick<RootState, "core">>): string | null =>
  state.core?.exchangeFilterId || state.core?.symbolFilterId || null;

export const appStateSelector = (state: Partial<Pick<RootState, "core">>): boolean =>
  state.core?.init ?? false;

export const serviceWorkerIsUpdatedSelector = (state: Partial<Pick<RootState, "core">>): boolean =>
  state.core?.serviceWorkerUpdated ?? false;

export const quoteSymbolSelector = (state: Partial<Pick<RootState, "core">>): QuoteSymbol =>
  state.core?.quoteSymbol ?? DEFAULT_QUOTE_SYMBOL;

export const dataModeSelector = (state: Partial<Pick<RootState, "core">>): DataMode =>
  state.core?.mode ?? "live";

export const isDemoModeSelector = (state: Partial<Pick<RootState, "core">>): boolean =>
  dataModeSelector(state) === "demo";

export const activeExchangeFilterIdSelector = (
  state: Partial<Pick<RootState, "core">>,
): string | null | undefined => state.core?.exchangeFilterId;

export const activeSymbolFilterSelector = (
  state: Partial<Pick<RootState, "core">>,
): string | null | undefined => state.core?.symbolFilterId;
