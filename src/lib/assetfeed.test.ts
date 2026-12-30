import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  canHaveCrowdMood,
  CrowdMoodError,
  fetchCrowdMood,
  getAssetFeedKey,
  setAssetFeedKey,
} from "@/lib/assetfeed";
import { clearStorage, exportStoreData, saveState } from "@/lib/localStorage";
import { decrypt } from "@/lib/crypto";

// Seven days ending two days before "today" (2026-12-30).
const series = [22, 23, 24, 25, 26, 27, 28].map((day) => ({ day: `2026-12-${day}`, value: 62 }));
const body = {
  data: {
    as_of: "2026-12-28",
    current: { value: 62, label: "Bullish" },
    insufficient_data: false,
    series,
  },
};

const fetchMock = vi.fn<typeof fetch>();

describe("assetfeed", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    window.localStorage.clear();
  });

  it("asks for seven days of one coin and returns the latest mood", async () => {
    fetchMock.mockResolvedValue(Response.json(body));

    await expect(fetchCrowdMood("BTC", "test-key")).resolves.toEqual({
      label: "Bullish",
      asOf: "2026-12-28",
    });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect((url as URL).href).toBe(
      "https://api.assetfeed.com/api/v2/get_market_index?class=crypto&identifier=BTC&days=7",
    );
    expect(init?.headers).toMatchObject({ Authorization: "Bearer test-key" });
    expect(init?.redirect).toBe("error");
  });

  it("returns null for a coin that is not covered", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 422 }));

    await expect(fetchCrowdMood("XYZ", "test-key")).resolves.toBeNull();
  });

  it("returns null when there is not enough data", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ data: { as_of: null, current: null, insufficient_data: true, series: [] } }),
    );

    await expect(fetchCrowdMood("BTC", "test-key")).resolves.toBeNull();
  });

  it.each([401, 402, 403, 429])("stops on status %i", async (status) => {
    fetchMock.mockResolvedValue(new Response("{}", { status }));

    await expect(fetchCrowdMood("BTC", "test-key")).rejects.toBeInstanceOf(CrowdMoodError);
  });

  it("skips stablecoins and fiat balances", () => {
    expect(canHaveCrowdMood("USDT")).toBe(false);
    expect(canHaveCrowdMood("EUR")).toBe(false);
    expect(canHaveCrowdMood("BTC")).toBe(true);
  });

  it("keeps the key out of the export and drops it on reset", async () => {
    setAssetFeedKey("  test-key  ");
    saveState({ apiKeys: { data: {} } });
    expect(getAssetFeedKey()).toBe("test-key");

    const exported = await decrypt(await exportStoreData("pass"), "pass");
    expect(JSON.stringify(exported)).not.toContain("test-key");

    clearStorage();
    expect(getAssetFeedKey()).toBe("");
  });
});
