import { createAction, createSelector, createSlice } from "@reduxjs/toolkit";
import type { ExchangeInfo, ExchangesState, RootState } from "@/lib/types";
import { initialExchangesState } from "@/store/defaults";
import type { AppThunk } from "@/store/thunk";

const exchangesLoading = createAction("EXCHANGES_LOADING");
const exchangesSuccess = createAction<{ exchangesList: ExchangeInfo[] }>(
  "EXCHANGES_SUCCESS",
);
const exchangesFailure = createAction<{ error: unknown }>("EXCHANGES_FAILURE");

const exchangesSlice = createSlice({
  name: "exchanges",
  initialState: initialExchangesState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(exchangesLoading, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(exchangesSuccess, (state, action) => {
        state.loading = false;
        state.error = null;
        state.data = [...action.payload.exchangesList];
        state.lastUpdated = Date.now();
      })
      .addCase(exchangesFailure, (state, action) => {
        state.loading = false;
        state.error = action.payload.error;
      });
  },
});

export default exchangesSlice.reducer;

export const initExchangesList =
  (): AppThunk<Promise<void>> => async (dispatch) => {
    dispatch(exchangesLoading());
    try {
      const { default: getExchangeApiService } =
        await import("@/lib/exchangeApiService");
      const { getExchangesList } = getExchangeApiService();
      const exchangesList = getExchangesList();

      dispatch(exchangesSuccess({ exchangesList }));
    } catch (error) {
      dispatch(exchangesFailure({ error }));
      throw error;
    }
  };

export const exchangesDataSelector = (
  state: Partial<Pick<RootState, "exchanges">>,
): ExchangesState => state.exchanges ?? ({} as ExchangesState);

export const exchangesListSelector = (
  state: Partial<Pick<RootState, "exchanges">>,
): ExchangeInfo[] => state.exchanges?.data ?? [];

export const exchangeByIdSelector = (id: string | null | undefined) =>
  createSelector(exchangesListSelector, (exchanges) =>
    exchanges.find((exchange) => exchange.id === id),
  );
