import { Provider } from "react-redux";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import PortfolioListContainer from "@/containers/PortfolioListContainer";
import SettingsModal from "@/containers/modals/SettingsModal";
import { clearCrowdMoodCache } from "@/hooks/useCrowdMood";
import { setAssetFeedKey } from "@/lib/assetfeed";
import type { DataMode } from "@/lib/constants";
import { makeStore } from "@/store/configureStore";

const fetchMock = vi.fn<typeof fetch>();

const answer = (label: string) =>
  Response.json({ data: { as_of: "2026-12-28", current: { value: 62, label } } });

const identifierOf = (input: unknown) => (input as URL).searchParams.get("identifier");

const renderList = (mode: DataMode = "live") => {
  const store = makeStore({
    core: {
      init: true,
      mode,
      exchangeFilterId: null,
      symbolFilterId: null,
      quoteSymbol: "USD",
    },
    portfolio: {
      binance: {
        loading: false,
        error: null,
        lastUpdated: null,
        data: { ETH: 1, USDT: 500, BTC: 2 },
      },
    },
  });
  render(
    <Provider store={store}>
      <PortfolioListContainer />
      <SettingsModal closeModal={() => {}} />
    </Provider>,
  );
};

describe("crowd mood in the portfolio list", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    setAssetFeedKey("");
    clearCrowdMoodCache();
    window.localStorage.clear();
  });

  it("requests nothing without a key", () => {
    renderList();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText(/Crowd mood is the lean/)).not.toBeInTheDocument();
  });

  it("requests nothing in demo mode", () => {
    setAssetFeedKey("test-key");
    renderList("demo");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText(/Crowd mood is the lean/)).not.toBeInTheDocument();
  });

  it("shows the mood next to each coin once a key is entered", async () => {
    fetchMock.mockImplementation(async (input) =>
      answer(identifierOf(input) === "BTC" ? "Bullish" : "Neutral"),
    );
    renderList();

    await userEvent.type(screen.getByLabelText("AssetFeed API key (optional)"), "test-key");
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "save" }));

    expect(await screen.findByText("crowd: Bullish (2026-12-28)")).toBeInTheDocument();
    expect(await screen.findByText("crowd: Neutral (2026-12-28)")).toBeInTheDocument();
    expect(
      fetchMock.mock.calls
        .map(([input]) => identifierOf(input))
        .sort((a, b) => String(a).localeCompare(String(b))),
    ).toEqual(["BTC", "ETH"]);
  });

  it("stops after a rejected key and says why", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
    setAssetFeedKey("bad-key");
    renderList();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "AssetFeed did not accept the API key.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
