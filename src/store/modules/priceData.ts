import { createAction, createSlice } from "@reduxjs/toolkit";
import { toast } from "sonner";
import { TIME_FRAMES, type TimeFrameId } from "@/lib/constants";
import { buildDemoCurrentPrices, buildDemoHistoData } from "@/lib/demoData";
import { fetchCurrentPrice, fetchOHLCV } from "@/lib/priceDataService";
import type { CurrentPriceData, HistoData, PriceDataState, RootState } from "@/lib/types";
import { isDemoModeSelector, quoteSymbolSelector } from "@/store/modules/core";
import { portfolioSymbolsSelector } from "@/store/modules/portfolio";
import { initialPriceDataState } from "@/store/defaults";
import type { AppThunk } from "@/store/thunk";

const histoPriceDataLoading = createAction("HISTO_PRICE_DATA_LOADING");
const histoPriceDataSuccess = createAction<HistoData | undefined>("HISTO_PRICE_DATA_SUCCESS");
const histoPriceDataFailure = createAction<unknown>("HISTO_PRICE_DATA_FAILURE");
const priceDataSetTimeframe = createAction<unknown>("PRICE_DATA_SET_TIMEFRAME");

const currentPriceDataLoading = createAction("CURRENT_PRICE_DATA_LOADING");
const currentPriceDataSuccess = createAction<CurrentPriceData | undefined>(
  "CURRENT_PRICE_DATA_SUCCESS",
);
const currentPriceDataFailure = createAction<unknown>("CURRENT_PRICE_DATA_FAILURE");

const isTimeFrameId = (value: unknown): value is TimeFrameId =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(TIME_FRAMES, value);

const priceDataSlice = createSlice({
  name: "priceData",
  initialState: initialPriceDataState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(histoPriceDataLoading, (state) => {
        state.histoDataLoading = true;
        state.histoDataError = false;
      })
      .addCase(histoPriceDataSuccess, (state, action) => {
        state.histoDataLoading = false;
        state.histoDataError = null;
        if (action.payload !== undefined) {
          state.histoData = action.payload;
        }
        state.histoDataLastUpdated = Date.now();
      })
      .addCase(histoPriceDataFailure, (state, action) => {
        state.histoDataLoading = false;
        state.histoDataError = action.payload;
      })
      .addCase(priceDataSetTimeframe, (state, action) => {
        const timeframe = action.payload;
        if (isTimeFrameId(timeframe)) {
          state.timeframe = timeframe;
        }
      })
      .addCase(currentPriceDataLoading, (state) => {
        state.currentPriceDataLoading = true;
        state.currentPriceDataError = false;
      })
      .addCase(currentPriceDataSuccess, (state, action) => {
        state.currentPriceDataLoading = false;
        state.currentPriceDataError = null;
        if (action.payload !== undefined) {
          state.currentPriceData = action.payload;
        }
        state.currentPriceDataLastUpdated = Date.now();
      })
      .addCase(currentPriceDataFailure, (state, action) => {
        state.currentPriceDataLoading = false;
        state.currentPriceDataError = action.payload;
      });
  },
});

export default priceDataSlice.reducer;

const notifyError = (message: string): void => {
  toast.error(message);
};

export const fetchHistoData = (): AppThunk<Promise<void>> => async (dispatch, getState) => {
  dispatch(histoPriceDataLoading());

  const state = getState();
  const params = {
    timeframe: state.priceData.timeframe,
    quoteSymbol: quoteSymbolSelector(state),
  };

  if (isDemoModeSelector(state)) {
    const symbols = portfolioSymbolsSelector()(state);
    const baseSymbols = Object.keys(symbols);
    dispatch(
      histoPriceDataSuccess(
        buildDemoHistoData({
          baseSymbols,
          timeframe: params.timeframe,
          quoteSymbol: params.quoteSymbol,
        }),
      ),
    );
    return;
  }

  try {
    const symbols = portfolioSymbolsSelector()(state);
    const baseSymbols = Object.keys(symbols);
    const data = await fetchOHLCV({ ...params, baseSymbols });

    dispatch(histoPriceDataSuccess(data));
  } catch (error) {
    notifyError("Failed to fetch chart data. Check console for more details");
    dispatch(histoPriceDataFailure(error));
  }
};

export const fetchCurrentPriceData = (): AppThunk<Promise<void>> => async (dispatch, getState) => {
  dispatch(currentPriceDataLoading());

  const state = getState();
  const quoteSymbol = quoteSymbolSelector(state);

  if (isDemoModeSelector(state)) {
    const symbols = portfolioSymbolsSelector()(state);
    const baseSymbols = Object.keys(symbols);
    dispatch(currentPriceDataSuccess(buildDemoCurrentPrices(baseSymbols, quoteSymbol)));
    return;
  }

  try {
    const symbols = portfolioSymbolsSelector()(state);
    const baseSymbols = Object.keys(symbols);
    const data = await fetchCurrentPrice({ quoteSymbol, baseSymbols });

    dispatch(currentPriceDataSuccess(data));
  } catch (error) {
    notifyError("Failed to fetch current price data. Check console for more details");
    dispatch(currentPriceDataFailure(error));
  }
};

export const changeTimeFrame =
  (timeframe: string): AppThunk<Promise<void>> =>
  async (dispatch) => {
    dispatch(priceDataSetTimeframe(timeframe));
    void dispatch(fetchCurrentPriceData());
    void dispatch(fetchHistoData());
  };

export const histoDataStateSelector = (state: Partial<Pick<RootState, "priceData">>): HistoData =>
  state.priceData?.histoData ?? {};

export const currentPriceDataStateSelector = (
  state: Partial<Pick<RootState, "priceData">>,
): CurrentPriceData => state.priceData?.currentPriceData ?? {};

export const activeTimeFrameSelector = (
  state: Partial<Pick<RootState, "priceData">>,
): TimeFrameId => state.priceData?.timeframe ?? initialPriceDataState.timeframe;

export type { PriceDataState };
