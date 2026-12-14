import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { TF_1H, TF_1D, TF_1W, TF_1M, TF_6M, TF_1Y, TF_2Y } from "@/lib/constants";
import { fetchCurrentPrice, fetchOHLCV, timeFrames } from "@/lib/priceDataService";

const requestUrl = (input: RequestInfo | URL): URL => {
  if (typeof input === "string") return new URL(input);
  if (input instanceof URL) return input;
  return new URL(input.url);
};

const jsonResponse = (body: unknown, status = 200): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as unknown as Response;

describe("priceDataService", () => {
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const calledUrl = (callIndex = 0): URL => {
    const input = fetchMock.mock.calls[callIndex]?.[0];
    return input ? requestUrl(input) : new URL("https://invalid.example/");
  };

  it("exposes the legacy timeframe definitions", () => {
    expect(timeFrames).toEqual({
      [TF_1H]: { urlPath: "histominute", limit: 60 },
      [TF_1D]: { urlPath: "histominute", limit: 1440 },
      [TF_1W]: { urlPath: "histohour", limit: 168 },
      [TF_1M]: { urlPath: "histohour", limit: 744 },
      [TF_6M]: { urlPath: "histoday", limit: 180 },
      [TF_1Y]: { urlPath: "histoday", limit: 360 },
      [TF_2Y]: { urlPath: "histoday", limit: 720 },
    });
  });

  it.each([
    [TF_1H, "histominute", "60"],
    [TF_1D, "histominute", "1440"],
    [TF_1W, "histohour", "168"],
    [TF_1M, "histohour", "744"],
    [TF_6M, "histoday", "180"],
    [TF_1Y, "histoday", "360"],
    [TF_2Y, "histoday", "720"],
  ] as const)(
    "fetches %s from %s with limit %s and parses timestamps",
    async (timeframe, expectedPath, expectedLimit) => {
      fetchMock.mockResolvedValue(
        jsonResponse({
          Response: "Success",
          Data: [
            {
              time: 1_700_000_000,
              close: 123.45,
              high: 130,
              low: 120,
              open: 124,
              volumefrom: 10,
              volumeto: 20,
            },
          ],
        }),
      );

      const result = await fetchOHLCV({
        baseSymbols: ["BTC"],
        quoteSymbol: "EUR",
        timeframe,
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const url = calledUrl();
      expect(url.origin).toBe("https://min-api.cryptocompare.com");
      expect(url.pathname).toBe(`/data/${expectedPath}`);
      expect(url.searchParams.get("tsym")).toBe("EUR");
      expect(url.searchParams.get("limit")).toBe(expectedLimit);
      expect(url.searchParams.get("fsym")).toBe("BTC");
      expect(url.searchParams.get("extraParam")).toBe("hodl.watch");

      const requestInit = fetchMock.mock.calls[0]?.[1];
      expect(requestInit?.signal).toBeDefined();
      expect(requestInit?.signal?.aborted).toBe(false);

      expect(result).toEqual({
        BTC: [
          {
            time: 1_700_000_000_000,
            close: 123.45,
            high: 130,
            low: 120,
            open: 124,
            volumefrom: 10,
            volumeto: 20,
          },
        ],
      });
    },
  );

  it("defaults fetchOHLCV to 1M and USD", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ Data: [] }));

    const result = await fetchOHLCV({ baseSymbols: "BTC" });

    expect(result).toEqual({ BTC: [] });
    const url = calledUrl();
    expect(url.pathname).toBe("/data/histohour");
    expect(url.searchParams.get("tsym")).toBe("USD");
    expect(url.searchParams.get("limit")).toBe("744");
    expect(url.searchParams.get("fsym")).toBe("BTC");
    expect(url.searchParams.get("extraParam")).toBe("hodl.watch");
  });

  it("dedupes baseSymbols, rejects the quote symbol, and merges requests", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = requestUrl(input);
      const fsym = url.searchParams.get("fsym");
      if (fsym === "BTC") {
        return jsonResponse({ Data: [{ time: 10, close: 1 }] });
      }
      return jsonResponse({ Data: [{ time: 20, close: 2 }] });
    });

    const result = await fetchOHLCV({
      baseSymbols: ["BTC", "ETH", "BTC", "USD", "ETH"],
      quoteSymbol: "USD",
      timeframe: TF_1H,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      fetchMock.mock.calls.map(([input]) => requestUrl(input).searchParams.get("fsym")),
    ).toEqual(["BTC", "ETH"]);
    expect(result).toEqual({
      BTC: [{ time: 10_000, close: 1 }],
      ETH: [{ time: 20_000, close: 2 }],
    });
  });

  it("returns {} without fetching when fetchOHLCV baseSymbols is empty or only the quote symbol", async () => {
    await expect(fetchOHLCV({ baseSymbols: [], quoteSymbol: "USD" })).resolves.toEqual({});
    await expect(fetchOHLCV({ baseSymbols: undefined, quoteSymbol: "USD" })).resolves.toEqual({});
    await expect(fetchOHLCV({ baseSymbols: ["USD"], quoteSymbol: "USD" })).resolves.toEqual({});
    await expect(fetchOHLCV({ baseSymbols: [""], quoteSymbol: "USD" })).resolves.toEqual({});

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns {} for each failed symbol in fetchOHLCV", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = requestUrl(input);
      const fsym = url.searchParams.get("fsym");
      if (fsym === "BTC") {
        return jsonResponse({ Response: "Error", Message: "rate limited" });
      }
      if (fsym === "ETH") {
        return jsonResponse({ Message: "upstream error" }, 500);
      }
      if (fsym === "LTC") {
        throw new Error("network failure");
      }
      return jsonResponse({ Data: [{ time: 5, close: 42 }] });
    });

    const result = await fetchOHLCV({
      baseSymbols: ["BTC", "ETH", "LTC", "XMR"],
      quoteSymbol: "USD",
    });

    expect(result).toEqual({ XMR: [{ time: 5_000, close: 42 }] });
  });

  it("returns {} when a single fetchOHLCV request fails", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));

    await expect(fetchOHLCV({ baseSymbols: ["BTC"], quoteSymbol: "USD" })).resolves.toEqual({});
  });

  it("fetches current prices via pricemulti and maps by quoteSymbol", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        BTC: { USD: 100, EUR: 90 },
        ETH: { USD: 200, EUR: 180 },
        LTC: { USD: 50 },
      }),
    );

    const result = await fetchCurrentPrice({
      baseSymbols: ["BTC", "ETH", "LTC"],
      quoteSymbol: "EUR",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const firstInput = fetchMock.mock.calls[0]?.[0];
    const rawUrl = firstInput ? requestUrl(firstInput).toString() : "";
    expect(rawUrl).toBe(
      "https://min-api.cryptocompare.com/data/pricemulti?fsyms=BTC,ETH,LTC&tsyms=EUR&extraParam=hodl.watch",
    );
    expect(result).toEqual({ BTC: 90, ETH: 180 });
  });

  it("accepts a single string base symbol for fetchCurrentPrice", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ BTC: { USD: 100 } }));

    const result = await fetchCurrentPrice({
      baseSymbols: "BTC",
      quoteSymbol: "USD",
    });

    expect(result).toEqual({ BTC: 100 });
  });

  it("returns {} without fetching when fetchCurrentPrice baseSymbols is empty", async () => {
    await expect(fetchCurrentPrice({ baseSymbols: [], quoteSymbol: "USD" })).resolves.toEqual({});
    await expect(
      fetchCurrentPrice({ baseSymbols: undefined, quoteSymbol: "USD" }),
    ).resolves.toEqual({});
    await expect(fetchCurrentPrice({ baseSymbols: [""], quoteSymbol: "USD" })).resolves.toEqual({});

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws on HTTP failure in fetchCurrentPrice", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ Message: "bad" }, 500));

    await expect(fetchCurrentPrice({ baseSymbols: ["BTC"], quoteSymbol: "USD" })).rejects.toThrow(
      /500/,
    );
  });

  it("throws on CryptoCompare API error in fetchCurrentPrice", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ Response: "Error", Message: "rate limited" }, 200));

    await expect(fetchCurrentPrice({ baseSymbols: ["BTC"], quoteSymbol: "USD" })).rejects.toThrow(
      "rate limited",
    );
  });

  it("throws on network failure in fetchCurrentPrice", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));

    await expect(fetchCurrentPrice({ baseSymbols: ["BTC"], quoteSymbol: "USD" })).rejects.toThrow(
      "network down",
    );
  });

  it("throws on malformed JSON in fetchCurrentPrice", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError("bad json");
      },
    } as unknown as Response);

    await expect(fetchCurrentPrice({ baseSymbols: ["BTC"], quoteSymbol: "USD" })).rejects.toThrow(
      /parse/i,
    );
  });

  it("aborts requests after the timeout", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          expect(signal).toBeDefined();
          signal?.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        }),
    );

    const request = fetchCurrentPrice({
      baseSymbols: ["BTC"],
      quoteSymbol: "USD",
    });
    const rejection = expect(request).rejects.toThrow("aborted");

    await vi.advanceTimersByTimeAsync(15_000);
    await rejection;

    const signal = fetchMock.mock.calls[0]?.[1]?.signal;
    expect(signal?.aborted).toBe(true);
  });
});
