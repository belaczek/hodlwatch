import type { ComponentProps } from "react";
import { Provider } from "react-redux";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ExchangeApiForm, {
  defaultErrorMessage,
  invalidProxyMessage,
} from "@/containers/ExchangeApiForm";
import { deleteApiKeys, saveApiCredentials } from "@/store/actions";
import { makeStore } from "@/store/configureStore";
import { DEFAULT_PROXY_URL } from "@/lib/constants";

const serviceMock = vi.hoisted(() => ({
  getExchangeRequiredCredentialsList: vi.fn(),
  getExchangeInstance: vi.fn(),
  testExchangeConnection: vi.fn(),
  fetchExchangeAccountBalance: vi.fn(),
  getExchangesList: vi.fn(),
}));

vi.mock("@/hooks/useExchangeApiService", () => ({
  useExchangeApiService: () => serviceMock,
}));

vi.mock("@/store/actions", () => ({
  saveApiCredentials: vi.fn((credentials: unknown) => ({
    type: "MOCK_SAVE_CREDENTIALS",
    payload: credentials,
  })),
  deleteApiKeys: vi.fn((exchangeId: string) => ({
    type: "MOCK_DELETE_API_KEYS",
    payload: exchangeId,
  })),
}));

const makeTestStore = () =>
  makeStore({
    core: {
      init: true,
      serviceWorkerUpdated: false,
      exchangeFilterId: null,
      symbolFilterId: null,
      quoteSymbol: "USD",
    },
    exchanges: {
      lastUpdated: null,
      loading: false,
      error: null,
      data: [
        { id: "binance", name: "Binance" },
        { id: "kraken", name: "Kraken" },
      ],
    },
    apiKeys: {
      useGlobalApiProxy: false,
      globalProxyUrl: DEFAULT_PROXY_URL,
      data: {
        binance: {
          exchangeId: "binance",
          apiKey: "pub",
          secret: "sec",
          uid: "myuid",
          password: "pw",
        },
      },
    },
  });

const renderForm = (
  props: Partial<ComponentProps<typeof ExchangeApiForm>> = {},
) => {
  const store = makeTestStore();
  const onCancel = vi.fn();
  const onSuccess = vi.fn();
  render(
    <Provider store={store}>
      <ExchangeApiForm onCancel={onCancel} onSuccess={onSuccess} {...props} />
    </Provider>,
  );
  return { store, onCancel, onSuccess };
};

describe("ExchangeApiForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    serviceMock.getExchangeRequiredCredentialsList.mockReturnValue({
      apiKey: true,
      secret: true,
      uid: true,
      password: true,
    });
    serviceMock.getExchangeInstance.mockReturnValue({ has: { CORS: true } });
    serviceMock.testExchangeConnection.mockResolvedValue({ total: {} });
  });

  it("initializes fields from saved credentials when editing", () => {
    renderForm({ editExchangeId: "binance" });

    expect(screen.getByText("Binance")).toBeInTheDocument();
    expect(screen.getByLabelText("public api key")).toHaveValue("pub");
    const secret = screen.getByLabelText("private api key (secret)");
    expect(secret).toHaveValue("sec");
    expect(secret).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("client ID")).toHaveValue("myuid");
    const password = screen.getByLabelText("password");
    expect(password).toHaveValue("pw");
    expect(password).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("enable proxy")).not.toBeChecked();
    expect(screen.queryByLabelText("proxy url")).not.toBeInTheDocument();
  });

  it("validates proxy URLs before testing the connection", async () => {
    const user = userEvent.setup();
    renderForm({ editExchangeId: "binance" });

    await user.click(screen.getByLabelText("enable proxy"));
    const proxyInput = screen.getByLabelText("proxy url");
    expect(proxyInput).toHaveValue(DEFAULT_PROXY_URL);
    fireEvent.change(proxyInput, { target: { value: "http://example.com" } });
    await user.click(screen.getByRole("button", { name: "save" }));

    expect(await screen.findByText(invalidProxyMessage)).toBeInTheDocument();
    expect(serviceMock.testExchangeConnection).not.toHaveBeenCalled();
    expect(saveApiCredentials).not.toHaveBeenCalled();
  });

  it("tests the connection with proxy and saves stripped credentials", async () => {
    const user = userEvent.setup();
    const { onSuccess } = renderForm({ editExchangeId: "binance" });

    await user.click(screen.getByLabelText("enable proxy"));
    fireEvent.change(screen.getByLabelText("proxy url"), {
      target: { value: "https://proxy.example.com/" },
    });
    await user.click(screen.getByRole("button", { name: "save" }));

    await waitFor(() => {
      expect(serviceMock.testExchangeConnection).toHaveBeenCalledWith(
        "binance",
        {
          apiKey: "pub",
          secret: "sec",
          uid: "myuid",
          password: "pw",
          proxy: "https://proxy.example.com/",
        },
      );
    });
    expect(saveApiCredentials).toHaveBeenCalledWith({
      exchangeId: "binance",
      apiKey: "pub",
      secret: "sec",
      uid: "myuid",
      password: "pw",
      proxy: "https://proxy.example.com/",
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it("shows the default error and CORS tip when testing fails", async () => {
    serviceMock.testExchangeConnection.mockRejectedValueOnce(new Error("boom"));
    const user = userEvent.setup();
    renderForm({ editExchangeId: "binance" });

    await user.click(screen.getByRole("button", { name: "save" }));

    expect(await screen.findByText(defaultErrorMessage)).toBeInTheDocument();
    expect(
      screen.getByText(/TIP: If you receive an error repatedly/),
    ).toBeInTheDocument();
    expect(saveApiCredentials).not.toHaveBeenCalled();
  });

  it("shows proxyRequired warning and lists unused exchanges when adding", async () => {
    serviceMock.getExchangeInstance.mockReturnValue({ has: { CORS: false } });
    const user = userEvent.setup();
    renderForm();

    const select = screen.getByRole("combobox");
    expect(
      screen.getByRole("option", { name: "select exchange" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Kraken" })).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "Binance" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "delete" })).toBeNull();

    await user.selectOptions(select, "kraken");
    expect(serviceMock.getExchangeRequiredCredentialsList).toHaveBeenCalledWith(
      "kraken",
    );
    expect(
      await screen.findByText(/This exchange API might require enabling proxy/),
    ).toBeInTheDocument();
  });

  it("opens the delete modal and does not submit when cancelling", async () => {
    const user = userEvent.setup();
    const { store, onCancel } = renderForm({ editExchangeId: "binance" });

    await user.click(screen.getByRole("button", { name: "cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "save" })).toHaveAttribute(
      "type",
      "submit",
    );
    expect(screen.getByRole("button", { name: "cancel" })).toHaveAttribute(
      "type",
      "button",
    );

    await user.click(screen.getByRole("button", { name: "delete" }));
    expect(store.getState().modals.modalType).toBe("DELETE_EXCHANGE_API");
    expect(store.getState().modals.props?.exchangeName).toBe("Binance");
    expect(serviceMock.testExchangeConnection).not.toHaveBeenCalled();
    expect(deleteApiKeys).not.toHaveBeenCalled();
  });
});
