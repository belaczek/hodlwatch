import { createAction, createSlice } from "@reduxjs/toolkit";
import type { ApiCredentials, RootState } from "@/lib/types";
import { initialApiKeysState } from "@/store/defaults";
import { deletePortfolioData } from "@/store/modules/portfolio";
import type { AppThunk } from "@/store/thunk";

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const isSafeKey = (key: string): boolean => !DANGEROUS_KEYS.has(key);

const setExchangeCredentialsAction = createAction<ApiCredentials>("SET_EXCHANGE_CREDENTIALS");
const deleteExchangeCredentialsAction = createAction<string>("DELETE_EXCHANGE_CREDENTIALS");
const toggleProxySettingsAction = createAction("TOGGLE_PROXY_SETTINGS");
const setProxyUrlAction = createAction<string>("SET_PROXY_URL");
const clearApiKeysAction = createAction("CLEAR_API_KEYS");

const apiKeysSlice = createSlice({
  name: "apiKeys",
  initialState: initialApiKeysState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(clearApiKeysAction, () => ({ ...initialApiKeysState }))
      .addCase(setExchangeCredentialsAction, (state, action) => {
        const { exchangeId, ...creds } = action.payload;
        if (typeof exchangeId !== "string" || !isSafeKey(exchangeId)) {
          return;
        }
        state.data = {
          ...state.data,
          [exchangeId]: { exchangeId, ...creds },
        };
      })
      .addCase(deleteExchangeCredentialsAction, (state, action) => {
        const exchangeId = action.payload;
        if (typeof exchangeId !== "string") {
          return;
        }
        const nextData = { ...state.data };
        delete nextData[exchangeId];
        state.data = nextData;
      })
      .addCase(toggleProxySettingsAction, (state) => {
        state.useGlobalApiProxy = !state.useGlobalApiProxy;
      })
      .addCase(setProxyUrlAction, (state, action) => {
        state.globalProxyUrl = action.payload;
      });
  },
});

export default apiKeysSlice.reducer;

export const clearApiKeys = clearApiKeysAction;

export const setExchangeCredentials = (
  creds: ApiCredentials,
): ReturnType<typeof setExchangeCredentialsAction> => {
  const { exchangeId, apiKey, secret, uid, password, proxy } = creds;
  return setExchangeCredentialsAction({
    exchangeId,
    apiKey,
    secret,
    uid,
    password,
    proxy,
  });
};

export const deleteExchangeCredentials =
  (exchangeId: string): AppThunk<void> =>
  (dispatch) => {
    dispatch(deleteExchangeCredentialsAction(exchangeId));
    dispatch(deletePortfolioData(exchangeId));
  };

export const toggleProxySettings = toggleProxySettingsAction;

export const setProxyUrl = setProxyUrlAction;

export const proxySettingsSelector = (state: Partial<Pick<RootState, "apiKeys">>) => ({
  useGlobalApiProxy: state.apiKeys?.useGlobalApiProxy ?? false,
  globalProxyUrl: state.apiKeys?.globalProxyUrl ?? initialApiKeysState.globalProxyUrl,
});

export const activeProxySelector = (state: Partial<Pick<RootState, "apiKeys">>): string | false => {
  const { useGlobalApiProxy, globalProxyUrl } = proxySettingsSelector(state);
  return useGlobalApiProxy && globalProxyUrl;
};

export const parseProxySettings =
  (state: Partial<Pick<RootState, "apiKeys">>) =>
  (
    apiKey: Partial<ApiCredentials> | undefined,
  ): Omit<ApiCredentials, "exchangeId"> & { exchangeId?: string } => {
    const globalProxy = activeProxySelector(state);
    return {
      ...apiKey,
      proxy: apiKey?.proxy || globalProxy,
    };
  };

export const apiKeysSelector = (
  state: Partial<Pick<RootState, "apiKeys">>,
): Record<string, ApiCredentials> => state.apiKeys?.data ?? {};

export const apiKeysByIdSelector =
  (exchangeId: string) =>
  (state: Partial<Pick<RootState, "apiKeys">>): ApiCredentials | undefined => {
    if (!isSafeKey(exchangeId)) {
      return undefined;
    }
    const apiKeys = apiKeysSelector(state);
    return Object.prototype.hasOwnProperty.call(apiKeys, exchangeId)
      ? apiKeys[exchangeId]
      : undefined;
  };
