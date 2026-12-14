import { createAction, createSelector, createSlice } from "@reduxjs/toolkit";
import { toast } from "sonner";
import { sum } from "@/lib/calcFloat";
import type { ApiCredentials, PortfolioState, RootState } from "@/lib/types";
import { apiKeysByIdSelector, apiKeysSelector, parseProxySettings } from "@/store/modules/apiKeys";
import { exchangesListSelector } from "@/store/modules/exchanges";
import type { AppThunk } from "@/store/thunk";

const deletePortfolioDataAction = createAction<{ exchangeId: string }>("DELETE_PORTFOLIO_DATA");
const portfolioDataLoading = createAction<{ exchangeId: string }>("PORTFOLIO_DATA_LOADING");
const portfolioDataSuccess = createAction<{
  exchangeId: string;
  data: Record<string, number>;
}>("PORTFOLIO_DATA_SUCCESS");
const portfolioDataFailure = createAction<{
  exchangeId: string;
  error: unknown;
}>("PORTFOLIO_DATA_FAILURE");
const replacePortfolioAction = createAction<PortfolioState>("REPLACE_PORTFOLIO");

const portfolioSlice = createSlice({
  name: "portfolio",
  initialState: {} as PortfolioState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(replacePortfolioAction, (_state, action) => {
        const next: PortfolioState = {};
        for (const [exchangeId, entry] of Object.entries(action.payload)) {
          if (exchangeId && entry) {
            next[exchangeId] = { ...entry, data: { ...entry.data } };
          }
        }
        return next;
      })
      .addCase(deletePortfolioDataAction, (state, action) => {
        const { exchangeId } = action.payload;
        if (Object.prototype.hasOwnProperty.call(state, exchangeId)) {
          delete state[exchangeId];
        }
      })
      .addCase(portfolioDataLoading, (state, action) => {
        const { exchangeId } = action.payload;
        if (!exchangeId) {
          return;
        }
        const previous = state[exchangeId];
        state[exchangeId] = {
          ...previous,
          error: null,
          loading: true,
          lastUpdated: previous?.lastUpdated ?? null,
          data: previous?.data ?? {},
        };
      })
      .addCase(portfolioDataSuccess, (state, action) => {
        const { exchangeId, data } = action.payload;
        if (!exchangeId) {
          return;
        }
        state[exchangeId] = {
          ...state[exchangeId],
          error: null,
          loading: false,
          lastUpdated: Date.now(),
          data: { ...data },
        };
      })
      .addCase(portfolioDataFailure, (state, action) => {
        const { exchangeId, error } = action.payload;
        if (!exchangeId) {
          return;
        }
        state[exchangeId] = {
          ...state[exchangeId],
          error,
          data: {},
          loading: false,
          lastUpdated: state[exchangeId]?.lastUpdated ?? null,
        };
      });
  },
});

export default portfolioSlice.reducer;

export const deletePortfolioData = (
  exchangeId: string,
): ReturnType<typeof deletePortfolioDataAction> => deletePortfolioDataAction({ exchangeId });

export const replacePortfolio = (
  state: PortfolioState,
): ReturnType<typeof replacePortfolioAction> => replacePortfolioAction(state);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const extractTotal = (value: unknown): Record<string, number> => {
  if (!isRecord(value)) {
    return {};
  }
  const total = value.total;
  if (!isRecord(total)) {
    return {};
  }
  const result: Record<string, number> = {};
  for (const [symbol, amount] of Object.entries(total)) {
    if (symbol === "__proto__" || symbol === "constructor" || symbol === "prototype") {
      continue;
    }
    if (typeof amount === "number" && Number.isFinite(amount)) {
      result[symbol] = amount;
    }
  }
  return result;
};

const notifyFetchError = (exchangeId: string, state: RootState): void => {
  const exchangeName = exchangesListSelector(state).find(
    (exchange) => exchange.id === exchangeId,
  )?.name;
  toast.error(`Failed to fetch data from ${exchangeName}`);
};

export const fetchPortfolioData =
  (exchangeId: string): AppThunk<Promise<void>> =>
  async (dispatch, getState) => {
    if (!exchangeId) {
      return;
    }

    dispatch(portfolioDataLoading({ exchangeId }));

    try {
      const { default: getExchangeApiService } = await import("@/lib/exchangeApiService");
      const { fetchExchangeAccountBalance } = getExchangeApiService();
      const state = getState();
      const credentials: ApiCredentials | undefined = apiKeysByIdSelector(exchangeId)(state);
      const restCredentials: Partial<ApiCredentials> = { ...credentials };
      delete restCredentials.exchangeId;
      const apiCredentials = parseProxySettings(state)(restCredentials);

      const data: unknown = await fetchExchangeAccountBalance(exchangeId, apiCredentials);
      const totalData = extractTotal(data);

      dispatch(portfolioDataSuccess({ exchangeId, data: totalData }));
    } catch (error) {
      notifyFetchError(exchangeId, getState());
      dispatch(portfolioDataFailure({ exchangeId, error }));
    }
  };

export const fetchAllPortfolioData = (): AppThunk<Promise<void>> => async (dispatch, getState) => {
  const state = getState();
  const apiKeys = apiKeysSelector(state);
  await Promise.all(
    Object.values(apiKeys).map(({ exchangeId }) => dispatch(fetchPortfolioData(exchangeId))),
  );
};

export const portfolioStateSelector = (
  state: Partial<Pick<RootState, "portfolio">>,
): PortfolioState => state.portfolio ?? {};

export const portfolioSymbolsSelector = ({
  exchangeId = null,
  symbol = null,
}: {
  exchangeId?: string | null;
  symbol?: string | null;
} = {}) =>
  createSelector(portfolioStateSelector, (portfolio) => {
    const exchanges: PortfolioState = exchangeId
      ? Object.prototype.hasOwnProperty.call(portfolio, exchangeId)
        ? { [exchangeId]: portfolio[exchangeId] }
        : {}
      : portfolio;

    let accumulated: Record<string, number> = {};
    for (const exchange of Object.values(exchanges)) {
      const holdings = exchange?.data ?? {};
      const next: Record<string, number> = { ...accumulated };
      for (const [key, value] of Object.entries(holdings)) {
        next[key] = Object.prototype.hasOwnProperty.call(accumulated, key)
          ? sum(accumulated[key], value)
          : value;
      }
      accumulated = next;
    }

    const filtered: Record<string, number> = {};
    for (const [key, value] of Object.entries(accumulated)) {
      if (!value) {
        continue;
      }
      if (symbol) {
        if (key === symbol) {
          filtered[key] = value;
        }
      } else {
        filtered[key] = value;
      }
    }
    return filtered;
  });
