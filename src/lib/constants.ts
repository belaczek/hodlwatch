export const APP_NAME = "hodl.watch";

export const DATA_MODES = ["live", "demo"] as const;
export type DataMode = (typeof DATA_MODES)[number];

export const DEFAULT_QUOTE_SYMBOL = "USD";
export const QUOTE_SYMBOL_LIST = ["USD", "EUR", "GBP", "CHF", "CZK"] as const;
export type QuoteSymbol = (typeof QUOTE_SYMBOL_LIST)[number];

export const DEFAULT_PROXY_URL = "http://localhost:8080/";

export const TF_1H = "TF_1H";
export const TF_1D = "TF_1D";
export const TF_1W = "TF_1W";
export const TF_1M = "TF_1M";
export const TF_6M = "TF_6M";
export const TF_1Y = "TF_1Y";
export const TF_2Y = "TF_2Y";

export const TIME_FRAME_IDS = [TF_1D, TF_1W, TF_1M, TF_6M, TF_1Y, TF_2Y] as const;

export type TimeFrameId = (typeof TIME_FRAME_IDS)[number];

export interface TimeFrameMeta {
  id: TimeFrameId;
  name: string;
  longName: string;
  chartDateFormat: string;
}

export const TIME_FRAMES: Record<TimeFrameId, TimeFrameMeta> = {
  [TF_1D]: {
    id: TF_1D,
    name: "1D",
    longName: "24 hours",
    chartDateFormat: "HH:mm",
  },
  [TF_1W]: {
    id: TF_1W,
    name: "1W",
    longName: "7 days",
    chartDateFormat: "dd HH:mm",
  },
  [TF_1M]: {
    id: TF_1M,
    name: "1M",
    longName: "30 days",
    chartDateFormat: "HH:mm dd/MM/yy",
  },
  [TF_6M]: {
    id: TF_6M,
    name: "6M",
    longName: "6 months",
    chartDateFormat: "dd/MM/yy",
  },
  [TF_1Y]: {
    id: TF_1Y,
    name: "1Y",
    longName: "1 year",
    chartDateFormat: "dd/MM/yy",
  },
  [TF_2Y]: {
    id: TF_2Y,
    name: "2Y",
    longName: "2 years",
    chartDateFormat: "dd/MM/yy",
  },
};

export const MODAL_TYPES = {
  RESET_APP_MODAL: "RESET_APP_MODAL",
  SETTINGS_MODAL: "SETTINGS_MODAL",
  DELETE_EXCHANGE_API: "DELETE_EXCHANGE_API",
  IMPORT_SETTINGS_MODAL: "IMPORT_SETTINGS_MODAL",
} as const;

export type ModalType = (typeof MODAL_TYPES)[keyof typeof MODAL_TYPES];
