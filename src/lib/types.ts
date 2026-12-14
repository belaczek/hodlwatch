import type { DataMode, ModalType, QuoteSymbol, TimeFrameId } from "./constants";

export type { ModalType };

export interface ExchangeInfo {
  id: string;
  name: string;
}

export interface RequiredCredentials {
  apiKey?: boolean;
  secret?: boolean;
  uid?: boolean;
  password?: boolean;
  [key: string]: boolean | undefined;
}

export interface ApiCredentials {
  exchangeId: string;
  apiKey?: string;
  secret?: string;
  uid?: string;
  password?: string;
  proxy?: string | false | null;
}

export interface HistoPricePoint {
  time: number;
  close: number;
  high?: number;
  low?: number;
  open?: number;
  volumefrom?: number;
  volumeto?: number;
  [key: string]: unknown;
}

export type HistoData = Record<string, HistoPricePoint[]>;
export type CurrentPriceData = Record<string, number>;

export interface PortfolioExchangeState {
  loading: boolean;
  error: unknown;
  lastUpdated: number | null;
  data: Record<string, number>;
}

export type PortfolioState = Record<string, PortfolioExchangeState>;

export interface ExchangesState {
  lastUpdated: number | null;
  loading: boolean;
  error: unknown;
  data: ExchangeInfo[];
}

export interface ApiKeysState {
  useGlobalApiProxy: boolean;
  globalProxyUrl: string;
  data: Record<string, ApiCredentials>;
}

export interface PriceDataState {
  histoDataLoading: boolean;
  histoDataError: unknown;
  histoDataLastUpdated: number | null;
  histoData: HistoData;
  timeframe: TimeFrameId;

  currentPriceDataLoading: boolean;
  currentPriceDataError: unknown;
  currentPriceDataLastUpdated: number | null;
  currentPriceData: CurrentPriceData;
}

export interface CoreState {
  init: boolean;
  serviceWorkerUpdated: boolean;
  mode: DataMode;
  exchangeFilterId: string | null;
  symbolFilterId: string | null;
  quoteSymbol: QuoteSymbol;
}

export interface ModalProps {
  exchangeName?: string;
  onSubmit?: () => void | Promise<void>;
  [key: string]: unknown;
}

export interface ModalsState {
  modalType: ModalType | null;
  props?: ModalProps;
}

export interface RootState {
  core: CoreState;
  portfolio: PortfolioState;
  exchanges: ExchangesState;
  apiKeys: ApiKeysState;
  priceData: PriceDataState;
  modals: ModalsState;
}
