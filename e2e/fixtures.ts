import type { Page } from "@playwright/test";

export const BASE_PRICES: Record<string, number> = {
  BTC: 100,
  LTC: 50,
};

export const QUOTE_RATES: Record<string, number> = {
  USD: 1,
  EUR: 0.9,
  GBP: 0.8,
  CHF: 0.85,
  CZK: 22,
};

export const HISTO_CLOSES: Record<string, number[]> = {
  BTC: [90, 100, 110],
  LTC: [45, 50, 55],
};

const HISTO_TIMES = [1_700_000_000, 1_700_003_600, 1_700_007_200];

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "*",
  "content-type": "application/json",
};

export interface CryptoCompareRequest {
  path: string;
  fsym?: string | null;
  fsyms?: string | null;
  tsym?: string | null;
  tsyms?: string | null;
  limit?: string | null;
}

export async function mockExternalApis(page: Page) {
  const cryptoRequests: CryptoCompareRequest[] = [];
  const coinmateRequests: string[] = [];

  await page.route("https://min-api.cryptocompare.com/**", async (route) => {
    const url = new URL(route.request().url());
    const params = url.searchParams;
    cryptoRequests.push({
      path: url.pathname,
      fsym: params.get("fsym"),
      fsyms: params.get("fsyms"),
      tsym: params.get("tsym"),
      tsyms: params.get("tsyms"),
      limit: params.get("limit"),
    });

    const tsyms = (params.get("tsyms") || params.get("tsym") || "USD").toUpperCase().split(",");
    const quoteRate = (quote: string) => QUOTE_RATES[quote] ?? 1;

    if (url.pathname.endsWith("/pricemulti")) {
      const fsyms = (params.get("fsyms") || "BTC").toUpperCase().split(",").filter(Boolean);
      const payload: Record<string, Record<string, number>> = {};
      for (const symbol of fsyms) {
        payload[symbol] = {};
        for (const quote of tsyms) {
          payload[symbol][quote] = (BASE_PRICES[symbol] ?? 10) * quoteRate(quote);
        }
      }
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify(payload),
      });
      return;
    }

    if (url.pathname.includes("/histo")) {
      const fsym = (params.get("fsym") || "BTC").toUpperCase();
      const quote = tsyms[0] || "USD";
      const closes = HISTO_CLOSES[fsym] ?? [10, 11, 12];
      const data = HISTO_TIMES.map((time, index) => ({
        time,
        close: closes[index] * quoteRate(quote),
        high: closes[index] * quoteRate(quote) * 1.05,
        low: closes[index] * quoteRate(quote) * 0.95,
        open: closes[index] * quoteRate(quote),
        volumefrom: 100,
        volumeto: 1000,
      }));
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({ Response: "Success", Data: data }),
      });
      return;
    }

    await route.fulfill({
      status: 404,
      headers: corsHeaders,
      body: JSON.stringify({ error: "not mocked" }),
    });
  });

  await page.route("https://coinmate.io/**", async (route) => {
    const request = route.request();
    coinmateRequests.push(request.url());
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
      return;
    }
    const url = new URL(request.url());
    if (url.pathname.endsWith("/tradingPairs")) {
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          error: false,
          errorMessage: null,
          data: [
            {
              name: "BTC_USD",
              firstCurrency: "BTC",
              secondCurrency: "USD",
              priceDecimals: 2,
              lotDecimals: 8,
              minAmount: 0.0002,
            },
            {
              name: "LTC_USD",
              firstCurrency: "LTC",
              secondCurrency: "USD",
              priceDecimals: 2,
              lotDecimals: 8,
              minAmount: 0.0002,
            },
          ],
        }),
      });
      return;
    }
    if (url.pathname.endsWith("/balances")) {
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          error: false,
          errorMessage: null,
          data: {
            BTC: { available: 1.5, reserved: 0, balance: 1.5 },
            LTC: { available: 2, reserved: 0, balance: 2 },
          },
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: corsHeaders,
      body: JSON.stringify({
        error: true,
        errorMessage: "Unexpected CoinMate endpoint in test",
        data: null,
      }),
    });
  });

  return { cryptoRequests, coinmateRequests };
}

export const seededState = {
  core: {
    init: true,
    quoteSymbol: "USD",
  },
  portfolio: {
    coinmate: {
      loading: false,
      error: null,
      lastUpdated: 1_700_000_000_000,
      data: {
        BTC: 1.5,
        LTC: 2,
      },
    },
  },
  apiKeys: {
    useGlobalApiProxy: false,
    globalProxyUrl: "http://localhost:8080/",
    data: {
      coinmate: {
        exchangeId: "coinmate",
        apiKey: "test-api-key",
        secret: "test-secret",
        uid: "test-uid",
        password: "",
      },
    },
  },
  priceData: {
    timeframe: "TF_1M",
  },
};

export async function seedState(page: Page, state: unknown) {
  await page.addInitScript((serialized) => {
    if (!window.sessionStorage.getItem("__hodlwatch_seeded")) {
      window.localStorage.setItem("state", serialized);
      window.sessionStorage.setItem("__hodlwatch_seeded", "1");
    }
  }, JSON.stringify(state));
  await page.goto("/app/");
}

export interface StoredState {
  core?: { init?: boolean; quoteSymbol?: string; mode?: string };
  apiKeys?: {
    data?: Record<string, { apiKey?: string; secret?: string; uid?: string }>;
  };
}

export async function readStoredState(page: Page): Promise<StoredState | null> {
  return page.evaluate(() => {
    const raw = window.localStorage.getItem("state");
    return raw ? (JSON.parse(raw) as StoredState) : null;
  });
}
