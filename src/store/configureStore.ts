import {
  combineReducers,
  configureStore as createReduxStore,
  type Reducer,
} from "@reduxjs/toolkit";
import {
  DATA_MODES,
  DEFAULT_PROXY_URL,
  QUOTE_SYMBOL_LIST,
  TIME_FRAMES,
  type DataMode,
  type QuoteSymbol,
  type TimeFrameId,
} from "@/lib/constants";
import { INITIAL_CORE_STATE } from "@/lib/coreDefaults";
import { loadState, saveState } from "@/lib/localStorage";
import { isPersistenceSuspended } from "@/lib/persistence";
import { sanitizeProxyUrl } from "@/lib/proxyUrl";
import type {
  ApiCredentials,
  ApiKeysState,
  CoreState,
  PortfolioExchangeState,
  PortfolioState,
  PriceDataState,
  RootState,
} from "@/lib/types";
import apiKeys from "@/store/modules/apiKeys";
import core from "@/store/modules/core";
import exchanges from "@/store/modules/exchanges";
import modals from "@/store/modules/modals";
import portfolio from "@/store/modules/portfolio";
import priceData from "@/store/modules/priceData";
import {
  initialApiKeysState,
  initialExchangesState,
  initialModalsState,
  initialPriceDataState,
} from "@/store/defaults";

export type { RootState } from "@/lib/types";
export type { AppDispatch } from "@/store/thunk";

const rootReducer: Reducer<RootState> = combineReducers({
  core,
  portfolio,
  exchanges,
  apiKeys,
  priceData,
  modals,
});

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const isSafeKey = (key: string): boolean => !DANGEROUS_KEYS.has(key);

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
};

const isQuoteSymbol = (value: unknown): value is QuoteSymbol =>
  typeof value === "string" && (QUOTE_SYMBOL_LIST as readonly string[]).includes(value);

const isDataMode = (value: unknown): value is DataMode =>
  typeof value === "string" && (DATA_MODES as readonly string[]).includes(value);

const isTimeFrameId = (value: unknown): value is TimeFrameId =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(TIME_FRAMES, value);

const sanitizeCore = (value: unknown): CoreState => {
  const result: CoreState = { ...INITIAL_CORE_STATE };
  if (!isPlainObject(value)) {
    return result;
  }
  if (typeof value.init === "boolean") {
    result.init = value.init;
  }
  if (isQuoteSymbol(value.quoteSymbol)) {
    result.quoteSymbol = value.quoteSymbol;
  }
  if (isDataMode(value.mode)) {
    result.mode = value.mode;
  }
  return result;
};

const sanitizeHoldings = (value: unknown): Record<string, number> => {
  const result: Record<string, number> = {};
  if (!isPlainObject(value)) {
    return result;
  }
  for (const [key, amount] of Object.entries(value)) {
    if (!isSafeKey(key)) {
      continue;
    }
    if (typeof amount === "number" && Number.isFinite(amount)) {
      result[key] = amount;
    }
  }
  return result;
};

const sanitizePortfolio = (value: unknown): PortfolioState => {
  if (!isPlainObject(value)) {
    return {};
  }
  const result: PortfolioState = {};
  for (const [exchangeId, rawEntry] of Object.entries(value)) {
    if (!isSafeKey(exchangeId) || !isPlainObject(rawEntry)) {
      continue;
    }
    const entry: PortfolioExchangeState = {
      loading: typeof rawEntry.loading === "boolean" ? rawEntry.loading : false,
      error: rawEntry.error ?? null,
      lastUpdated:
        typeof rawEntry.lastUpdated === "number" && Number.isFinite(rawEntry.lastUpdated)
          ? rawEntry.lastUpdated
          : null,
      data: sanitizeHoldings(rawEntry.data),
    };
    result[exchangeId] = entry;
  }
  return result;
};

const sanitizeCredentialsEntry = (exchangeId: string, value: unknown): ApiCredentials | null => {
  if (!isPlainObject(value)) {
    return null;
  }
  const credentials: ApiCredentials = { exchangeId };
  const stringFields = ["apiKey", "secret", "uid", "password"] as const;
  for (const field of stringFields) {
    const rawValue = value[field];
    if (typeof rawValue === "string") {
      credentials[field] = rawValue;
    }
  }
  const proxy = value.proxy;
  if (typeof proxy === "string") {
    const validProxy = sanitizeProxyUrl(proxy);
    if (validProxy) {
      credentials.proxy = validProxy;
    }
  } else if (proxy === false || proxy === null) {
    credentials.proxy = proxy;
  }
  return credentials;
};

const sanitizeApiKeys = (value: unknown): ApiKeysState => {
  const result: ApiKeysState = {
    useGlobalApiProxy: initialApiKeysState.useGlobalApiProxy,
    globalProxyUrl: DEFAULT_PROXY_URL,
    data: {},
  };
  if (!isPlainObject(value)) {
    return result;
  }
  if (typeof value.useGlobalApiProxy === "boolean") {
    result.useGlobalApiProxy = value.useGlobalApiProxy;
  }
  const globalProxyUrl = sanitizeProxyUrl(value.globalProxyUrl);
  if (globalProxyUrl) {
    result.globalProxyUrl = globalProxyUrl;
  }
  // Support both the legacy module shape { data: { ... } } and the plain
  // imported credentials map { [exchangeId]: credentials }.
  const credentialsMap = isPlainObject(value.data) ? value.data : value;
  for (const [exchangeId, rawCredentials] of Object.entries(credentialsMap)) {
    if (
      exchangeId.length === 0 ||
      exchangeId === "data" ||
      exchangeId === "useGlobalApiProxy" ||
      exchangeId === "globalProxyUrl" ||
      !isSafeKey(exchangeId) ||
      !isPlainObject(rawCredentials)
    ) {
      continue;
    }
    const credentials = sanitizeCredentialsEntry(exchangeId, rawCredentials);
    if (credentials) {
      result.data[exchangeId] = credentials;
    }
  }
  return result;
};

const sanitizePriceData = (value: unknown): PriceDataState => {
  const result: PriceDataState = {
    ...initialPriceDataState,
    histoData: {},
    currentPriceData: {},
  };
  if (!isPlainObject(value)) {
    return result;
  }
  if (isTimeFrameId(value.timeframe)) {
    result.timeframe = value.timeframe;
  }
  return result;
};

/**
 * Merge any persisted/legacy value with current default state, rejecting
 * malformed entries instead of trusting localStorage.
 */
export const migratePersistedState = (raw: unknown): RootState => {
  const source = isPlainObject(raw) ? raw : {};
  return {
    core: sanitizeCore(source.core),
    portfolio: sanitizePortfolio(source.portfolio),
    exchanges: { ...initialExchangesState, data: [] },
    apiKeys: sanitizeApiKeys(source.apiKeys),
    priceData: sanitizePriceData(source.priceData),
    modals: { ...initialModalsState },
  };
};

const applyPreloadedState = (base: RootState, preloadedState?: Partial<RootState>): RootState => {
  if (!preloadedState) {
    return base;
  }
  return {
    core: preloadedState.core ? { ...base.core, ...preloadedState.core } : base.core,
    portfolio: preloadedState.portfolio ?? base.portfolio,
    exchanges: preloadedState.exchanges
      ? { ...base.exchanges, ...preloadedState.exchanges }
      : base.exchanges,
    apiKeys: preloadedState.apiKeys ? { ...base.apiKeys, ...preloadedState.apiKeys } : base.apiKeys,
    priceData: preloadedState.priceData
      ? { ...base.priceData, ...preloadedState.priceData }
      : base.priceData,
    modals: preloadedState.modals ? { ...base.modals, ...preloadedState.modals } : base.modals,
  };
};

type Throttled<Args extends unknown[]> = ((...args: Args) => void) & {
  flush: () => void;
};

const throttle = <Args extends unknown[]>(
  fn: (...args: Args) => void,
  wait: number,
): Throttled<Args> => {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let lastInvokeTime = 0;
  let pendingArgs: Args | null = null;

  const invoke = (args: Args) => {
    lastInvokeTime = Date.now();
    fn(...args);
  };

  const throttled = ((...args: Args) => {
    const now = Date.now();
    pendingArgs = args;
    const elapsed = now - lastInvokeTime;
    if (lastInvokeTime === 0 || elapsed >= wait) {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      invoke(args);
      pendingArgs = null;
    } else if (timeoutId === null) {
      timeoutId = setTimeout(() => {
        timeoutId = null;
        if (pendingArgs !== null) {
          const latestArgs = pendingArgs;
          pendingArgs = null;
          invoke(latestArgs);
        }
      }, wait - elapsed);
    }
  }) as Throttled<Args>;

  throttled.flush = () => {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (pendingArgs !== null) {
      const latestArgs = pendingArgs;
      pendingArgs = null;
      invoke(latestArgs);
    }
  };

  return throttled;
};

/**
 * Get configured redux store instance.
 */
export const makeStore = (preloadedState?: Partial<RootState>) => {
  const persistedState = migratePersistedState(loadState());
  const initialState = applyPreloadedState(persistedState, preloadedState);

  const store = createReduxStore({
    reducer: rootReducer,
    preloadedState: initialState,
    devTools: false,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: false,
        immutableCheck: false,
      }),
  });

  const persist = throttle(() => {
    if (isPersistenceSuspended()) {
      return;
    }
    const {
      portfolio: portfolioState,
      core: coreState,
      apiKeys: apiKeysState,
      priceData: priceDataState,
    } = store.getState();
    saveState({
      portfolio: portfolioState,
      core: { init: coreState.init, quoteSymbol: coreState.quoteSymbol, mode: coreState.mode },
      priceData: { timeframe: priceDataState.timeframe },
      apiKeys: apiKeysState,
    });
  }, 500);

  store.subscribe(persist);

  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", () => persist.flush());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        persist.flush();
      }
    });
  }

  return store;
};

export const configureStore = makeStore;

export type AppStore = ReturnType<typeof makeStore>;
