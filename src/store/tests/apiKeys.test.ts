import { describe, expect, test } from "vite-plus/test";
import { DEFAULT_PROXY_URL } from "@/lib/constants";
import type { ApiCredentials, RootState } from "@/lib/types";
import { makeStore } from "@/store/configureStore";
import reducer, {
  activeProxySelector,
  apiKeysByIdSelector,
  apiKeysSelector,
  clearApiKeys,
  deleteExchangeCredentials,
  parseProxySettings,
  proxySettingsSelector,
  setExchangeCredentials,
  setProxyUrl,
  toggleProxySettings,
} from "@/store/modules/apiKeys";

const initialState = {
  useGlobalApiProxy: false,
  globalProxyUrl: DEFAULT_PROXY_URL,
  data: {},
};

test("reducer should return initial state", () => {
  const state = reducer(undefined, { type: "@@INIT" });
  expect(state).toEqual(initialState);
});

describe("apiKeys actions", () => {
  test("should set api credentials", () => {
    const testCreds: ApiCredentials = {
      exchangeId: "test",
      apiKey: "1234",
      secret: "secret",
      uid: "123",
      password: "password",
      proxy: "proxy",
    };
    const state = reducer(initialState, setExchangeCredentials(testCreds));
    expect(state).toHaveProperty("data");
    expect(state.data).toHaveProperty(testCreds.exchangeId, testCreds);
  });

  test("should delete api credentials", () => {
    const exchange1: ApiCredentials = {
      exchangeId: "exchange1",
      apiKey: "123243",
      secret: "sdgsdfg",
    };
    const exchange2: ApiCredentials = {
      exchangeId: "exchange2",
      apiKey: "123243",
      secret: "sdgsdfg",
      proxy: "https://bla.com",
    };
    let state = reducer(initialState, setExchangeCredentials(exchange1));
    state = reducer(state, setExchangeCredentials(exchange2));

    state = reducer(state, {
      type: "DELETE_EXCHANGE_CREDENTIALS",
      payload: exchange1.exchangeId,
    });

    expect(state.data).not.toHaveProperty(exchange1.exchangeId);
    expect(state.data).toHaveProperty(exchange2.exchangeId);
  });

  test("should toggle global proxy settings", () => {
    const state = reducer(initialState, toggleProxySettings());
    expect(state).toHaveProperty("useGlobalApiProxy", true);
    const toggledBack = reducer(state, toggleProxySettings());
    expect(toggledBack).toHaveProperty("useGlobalApiProxy", false);
  });

  test("should change global proxy url", () => {
    const proxy = "http://bla.com";
    const state = reducer(initialState, setProxyUrl(proxy));
    expect(state).toHaveProperty("globalProxyUrl", proxy);
  });

  test("clearApiKeys resets to the initial state keeping proxy defaults", () => {
    let state = reducer(
      initialState,
      setExchangeCredentials({
        exchangeId: "coinmate",
        apiKey: "key",
        secret: "secret",
      }),
    );
    state = reducer(state, setProxyUrl("http://custom.example/"));
    state = reducer(state, toggleProxySettings());

    state = reducer(state, clearApiKeys());

    expect(state).toEqual(initialState);
  });

  test("deleteExchangeCredentials thunk deletes credentials and portfolio data", () => {
    const store = makeStore();
    store.dispatch(
      setExchangeCredentials({
        exchangeId: "coinmate",
        apiKey: "key",
        secret: "secret",
      }),
    );
    expect(store.getState().apiKeys.data).toHaveProperty("coinmate");
    const storeWithPortfolio = makeStore({
      apiKeys: {
        ...initialState,
        data: {
          coinmate: { exchangeId: "coinmate", apiKey: "key", secret: "secret" },
        },
      },
      portfolio: {
        coinmate: {
          loading: false,
          error: null,
          lastUpdated: 1,
          data: { BTC: 1 },
        },
      },
    });
    storeWithPortfolio.dispatch(deleteExchangeCredentials("coinmate"));
    expect(storeWithPortfolio.getState().apiKeys.data).not.toHaveProperty("coinmate");
    expect(storeWithPortfolio.getState().portfolio).not.toHaveProperty("coinmate");
  });
});

describe("apiKeys selectors", () => {
  const testState: Pick<RootState, "apiKeys"> = {
    apiKeys: {
      useGlobalApiProxy: true,
      globalProxyUrl: DEFAULT_PROXY_URL,
      data: {
        exchange1: {
          apiKey: "1234",
          exchangeId: "bla",
        },
        exchange2: {
          apiKey: "12345",
          exchangeId: "blaa",
          proxy: "proxy",
        },
      },
    },
  };

  test("should select global proxy settings", () => {
    const res = proxySettingsSelector(testState);

    expect(res).toHaveProperty("useGlobalApiProxy");
    expect(res).toHaveProperty("globalProxyUrl");
  });

  test("should select active global proxy", () => {
    const res = activeProxySelector(testState);
    expect(res).toEqual(DEFAULT_PROXY_URL);
  });

  test("should return null when global proxy not enabled", () => {
    const state: Pick<RootState, "apiKeys"> = {
      apiKeys: { ...testState.apiKeys, useGlobalApiProxy: false },
    };
    const res = activeProxySelector(state);
    expect(res).toBeFalsy();
  });

  test("should parse correct proxy address", () => {
    const res = parseProxySettings(testState)(testState.apiKeys.data.exchange2);
    expect(res).toHaveProperty("proxy", "proxy");
  });

  test("should fall back to global proxy when credential proxy is missing", () => {
    const res = parseProxySettings(testState)(testState.apiKeys.data.exchange1);
    expect(res).toHaveProperty("proxy", DEFAULT_PROXY_URL);
  });

  test("should select all api Keys", () => {
    const res = apiKeysSelector(testState);
    expect(res).toEqual(testState.apiKeys.data);
  });

  test("should select apiKey by Id", () => {
    const res = apiKeysByIdSelector("exchange2")(testState);
    expect(res).toEqual(testState.apiKeys.data.exchange2);
  });

  test("should ignore dangerous keys", () => {
    expect(apiKeysByIdSelector("__proto__")(testState)).toBeUndefined();
  });
});
