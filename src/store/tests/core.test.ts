import { describe, expect, test } from "vite-plus/test";
import { DEFAULT_QUOTE_SYMBOL } from "@/lib/constants";
import type { CoreState } from "@/lib/types";
import { makeStore } from "@/store/configureStore";
import reducer, {
  activeExchangeFilterIdSelector,
  activeFilterSelector,
  activeSymbolFilterSelector,
  appStateSelector,
  dataModeSelector,
  getInitializedCoreState,
  isDemoModeSelector,
  quoteSymbolSelector,
  resetFilters,
  serviceWorkerIsUpdatedSelector,
  setAppInitialized,
  setExchangeFilter,
  setQuoteCurrency,
  setSymbolFilter,
  startDemoMode,
  updateServiceWorker,
} from "@/store/modules/core";

const initialState: CoreState = {
  init: false,
  serviceWorkerUpdated: false,
  mode: "live",
  exchangeFilterId: null,
  symbolFilterId: null,
  quoteSymbol: DEFAULT_QUOTE_SYMBOL,
};

test("reducer should return initial state", () => {
  const state = reducer(undefined, { type: "@@INIT" });
  expect(state).toEqual(initialState);
});

test("getInitializedCoreState function should return initialized state", () => {
  const core = getInitializedCoreState();
  expect(core).toHaveProperty("init", true);
});

describe("core actions", () => {
  test("should set app initialized", () => {
    const state = reducer(initialState, setAppInitialized());
    expect(state).toHaveProperty("init", true);
  });

  test("should set sw update", () => {
    const state = reducer(initialState, updateServiceWorker());
    expect(state).toHaveProperty("serviceWorkerUpdated", true);
  });

  test("should set symbol filter and clear exchange filter", () => {
    const state = reducer(
      { ...initialState, exchangeFilterId: "coinmate" },
      setSymbolFilter("BTC"),
    );
    expect(state).toHaveProperty("symbolFilterId", "BTC");
    expect(state).toHaveProperty("exchangeFilterId", null);
  });

  test("should set exchange filter and clear symbol filter", () => {
    const state = reducer(
      { ...initialState, symbolFilterId: "BTC" },
      setExchangeFilter("coinmate"),
    );
    expect(state).toHaveProperty("exchangeFilterId", "coinmate");
    expect(state).toHaveProperty("symbolFilterId", null);
  });

  test("should set quote currency", () => {
    const state = reducer(initialState, setQuoteCurrency("EUR"));
    expect(state).toHaveProperty("quoteSymbol", "EUR");
  });

  test("startDemoMode initializes, enters demo mode and clears filters", () => {
    const state = reducer(
      { ...initialState, exchangeFilterId: "binance", symbolFilterId: "BTC" },
      startDemoMode(),
    );
    expect(state).toHaveProperty("init", true);
    expect(state).toHaveProperty("mode", "demo");
    expect(state).toHaveProperty("exchangeFilterId", null);
    expect(state).toHaveProperty("symbolFilterId", null);
  });

  test("should not set invalid quote currency", () => {
    const state = reducer(initialState, setQuoteCurrency("EURO"));
    expect(state).toHaveProperty("quoteSymbol", DEFAULT_QUOTE_SYMBOL);
  });

  test("resetFilters clears both filters", () => {
    const store = makeStore({
      core: {
        ...initialState,
        exchangeFilterId: "coinmate",
        symbolFilterId: "BTC",
      },
    });
    store.dispatch(resetFilters());
    expect(store.getState().core.exchangeFilterId).toBeNull();
    expect(store.getState().core.symbolFilterId).toBeNull();
  });
});

describe("core selectors", () => {
  test("should select active filter", () => {
    const filter = "BTC";
    const state = { core: { ...initialState, symbolFilterId: filter } };
    expect(activeFilterSelector(state)).toEqual(filter);
    expect(activeSymbolFilterSelector(state)).toEqual(filter);
  });

  test("should select symbol filter", () => {
    const filter = "BTC";
    const state = { core: { ...initialState, symbolFilterId: filter } };
    expect(activeSymbolFilterSelector(state)).toEqual(filter);
  });

  test("should select exchange filter", () => {
    const filter = "coinmate";
    const state = { core: { ...initialState, exchangeFilterId: filter } };
    expect(activeExchangeFilterIdSelector(state)).toEqual(filter);
    expect(activeFilterSelector(state)).toEqual(filter);
  });

  test("should select app init state", () => {
    const state = { core: { ...initialState, init: true } };
    expect(appStateSelector(state)).toEqual(true);
    expect(appStateSelector({ core: initialState })).toEqual(false);
  });

  test("should select sw update state", () => {
    const state = { core: { ...initialState, serviceWorkerUpdated: true } };
    expect(serviceWorkerIsUpdatedSelector(state)).toEqual(true);
  });

  test("should quote symbol", () => {
    const state = { core: { ...initialState } };
    expect(quoteSymbolSelector(state)).toEqual(DEFAULT_QUOTE_SYMBOL);
  });

  test("data mode defaults to live", () => {
    expect(dataModeSelector({ core: initialState })).toBe("live");
    expect(isDemoModeSelector({ core: initialState })).toBe(false);
  });

  test("data mode detects demo", () => {
    const state = { core: { ...initialState, mode: "demo" as const } };
    expect(dataModeSelector(state)).toBe("demo");
    expect(isDemoModeSelector(state)).toBe(true);
  });
});
