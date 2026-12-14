import { DEFAULT_PROXY_URL, DEFAULT_QUOTE_SYMBOL, TF_1M } from "@/lib/constants";
import type {
  ApiKeysState,
  CoreState,
  ExchangesState,
  ModalsState,
  PriceDataState,
} from "@/lib/types";

export const initialCoreState: CoreState = {
  init: false,
  serviceWorkerUpdated: false,
  mode: "live",
  exchangeFilterId: null,
  symbolFilterId: null,
  quoteSymbol: DEFAULT_QUOTE_SYMBOL,
};

export const getInitializedCoreState = (): CoreState => ({
  ...initialCoreState,
  init: true,
});

export const initialApiKeysState: ApiKeysState = {
  useGlobalApiProxy: false,
  globalProxyUrl: DEFAULT_PROXY_URL,
  data: {},
};

export const initialExchangesState: ExchangesState = {
  lastUpdated: null,
  loading: false,
  error: false,
  data: [],
};

export const initialPriceDataState: PriceDataState = {
  histoDataLoading: false,
  histoDataError: false,
  histoDataLastUpdated: null,
  histoData: {},
  timeframe: TF_1M,

  currentPriceDataLoading: false,
  currentPriceDataError: false,
  currentPriceDataLastUpdated: null,
  currentPriceData: {},
};

export const initialModalsState: ModalsState = {
  modalType: null,
};
