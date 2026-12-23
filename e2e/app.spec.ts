import { expect, test } from "@playwright/test";
import { mockExternalApis, readStoredState, seededState, seedState } from "./fixtures";

test.describe("hodl.watch", () => {
  test("intro screen starts the app and initializes storage", async ({ page }) => {
    await mockExternalApis(page);
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "hodl.watch" })).toBeVisible();
    await expect(page.getByText("cryptocurrency portfolio tracking app")).toBeVisible();
    await expect(
      page.getByText("hodl.watch uses browsers local storage to ensure its functionality"),
    ).toBeVisible();

    await page.getByRole("button", { name: "start using" }).click();
    await expect(page).toHaveURL(/\/app\/?$/);
    await expect(page.getByRole("button", { name: "add exchange" })).toBeVisible({
      timeout: 15_000,
    });

    await expect.poll(async () => (await readStoredState(page))?.core?.init).toBe(true);

    await page.goto("/");
    await expect(page).toHaveURL(/\/app\/?$/);
  });

  test("redirects to intro when app is not initialized", async ({ page }) => {
    await mockExternalApis(page);
    await page.goto("/app/");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "start using" })).toBeVisible();
  });

  test("renders portfolio dashboard, filters, timeframes and quote currency", async ({ page }) => {
    const { cryptoRequests } = await mockExternalApis(page);
    await seedState(page, seededState);

    await expect(page.getByText("Portfolio Market Value")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText("250 USD").first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText("30 days change")).toBeVisible();
    await expect(page.getByText(/\+11\.11/)).toBeVisible();
    await expect(page.getByText(/\+25 USD/)).toBeVisible();

    await expect(page.getByText("portfolio", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "BTC" })).toBeVisible();
    await expect(page.getByText("150 USD").first()).toBeVisible();
    await expect(page.getByText("100 USD").first()).toBeVisible();
    await expect(page.locator("svg.recharts-surface")).toBeVisible();
    await expect(page.getByRole("button", { name: "CoinMate" })).toBeVisible();

    // filter by symbol
    await page.getByRole("button", { name: "BTC" }).click();
    await expect(page.getByText("Detail")).toBeVisible();
    await expect(page.getByText("Current Price")).toBeVisible();
    await expect(page.getByText("150 USD").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "back to all" })).toBeVisible();
    await expect(page.getByRole("button", { name: "LTC" })).toHaveCount(0);

    await page.getByRole("button", { name: "back to all" }).click();
    await expect(page.getByText("250 USD").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "LTC" })).toBeVisible();

    // filter by exchange
    await page.getByRole("button", { name: "CoinMate" }).click();
    await expect(page.getByText("Detail")).toBeVisible();
    await expect(page.getByText("portfolio at CoinMate")).toBeVisible();
    await expect(page.getByRole("button", { name: "back to all" })).toBeVisible();
    await page.getByRole("button", { name: "back to all" }).click();

    // timeframe change
    const histoBefore = cryptoRequests.length;
    await page.getByRole("tab", { name: "1W" }).click();
    await expect(page.getByText("7 days change")).toBeVisible();
    await expect.poll(() => cryptoRequests.length).toBeGreaterThan(histoBefore);

    // quote currency change
    await page.getByRole("button", { name: "Options" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("quote currency").selectOption("EUR");
    await expect(page.getByText("225 EUR").first()).toBeVisible({
      timeout: 15_000,
    });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });

  test("settings exports, validates and imports credentials, then resets", async ({ page }) => {
    await mockExternalApis(page);
    await seedState(page, seededState);
    await expect(page.getByText("250 USD").first()).toBeVisible({
      timeout: 20_000,
    });

    await page.getByRole("button", { name: "Options" }).click();
    let dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "settings" })).toBeVisible();

    await dialog.getByRole("button", { name: "generate export string" }).click();
    const exportArea = dialog.getByLabel("Exported settings string");
    await expect(exportArea).toBeVisible();
    const exported = await exportArea.inputValue();
    expect(exported.length).toBeGreaterThan(20);
    expect(exported).not.toContain("test-secret");
    expect(exported).not.toContain("test-api-key");

    // invalid import fails validation
    await dialog.getByPlaceholder("Paste your exported settings").fill("garbage");
    await dialog.getByRole("button", { name: "import", exact: true }).click();
    await expect(dialog.getByText("Invalid import string")).toBeVisible();

    // valid import asks for confirmation then reloads and restores credentials
    await dialog.getByPlaceholder("Paste your exported settings").fill(exported);
    await dialog.getByRole("button", { name: "import", exact: true }).click();
    await expect(
      page.getByText("Importing new settings will rewrite all current settings."),
    ).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "confirm import" }).click();
    await expect(page.getByText("250 USD").first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole("button", { name: "CoinMate" })).toBeVisible();

    // reset app deletes storage and returns to intro
    await page.getByRole("button", { name: "Options" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "RESET" }).click();
    await expect(
      page.getByText("Are you sure you want to delete all your data? This step can not be undone."),
    ).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "confirm reset" }).click();
    await expect(page.getByRole("button", { name: "start using" })).toBeVisible({
      timeout: 15_000,
    });
    await expect.poll(async () => (await readStoredState(page))?.core?.init ?? false).toBe(false);
  });

  test("importing credentials replaces the currently stored credentials", async ({ browser }) => {
    const makeSeeded = (apiKey: string, secret: string) => ({
      ...seededState,
      apiKeys: {
        ...seededState.apiKeys,
        data: {
          coinmate: {
            exchangeId: "coinmate",
            apiKey,
            secret,
            uid: "uid",
            password: "",
          },
        },
      },
    });

    const sourceContext = await browser.newContext();
    const sourcePage = await sourceContext.newPage();
    await mockExternalApis(sourcePage);
    await seedState(sourcePage, makeSeeded("new-api-key", "new-secret"));
    await expect(sourcePage.getByText("250 USD").first()).toBeVisible({ timeout: 20_000 });
    await sourcePage.getByRole("button", { name: "Options" }).click();
    await sourcePage.getByRole("button", { name: "generate export string" }).click();
    const exported = await sourcePage.getByLabel("Exported settings string").inputValue();
    await sourceContext.close();

    const targetContext = await browser.newContext();
    const page = await targetContext.newPage();
    await mockExternalApis(page);
    await seedState(page, makeSeeded("old-api-key", "old-secret"));
    await expect(page.getByText("250 USD").first()).toBeVisible({ timeout: 20_000 });

    await page.getByRole("button", { name: "Options" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByPlaceholder("Paste your exported settings").fill(exported);
    await dialog.getByRole("button", { name: "import", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "confirm import" }).click();

    await expect(page.getByText("250 USD").first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(700);
    await expect
      .poll(async () => (await readStoredState(page))?.apiKeys?.data?.coinmate?.apiKey)
      .toBe("new-api-key");
    await expect
      .poll(async () => (await readStoredState(page))?.apiKeys?.data?.coinmate?.secret)
      .toBe("new-secret");
    await targetContext.close();
  });

  test("reset app clears stored state even when confirmed right after opening", async ({
    page,
  }) => {
    await mockExternalApis(page);
    await seedState(page, seededState);
    await expect(page.getByText("250 USD").first()).toBeVisible({ timeout: 20_000 });

    await page.getByRole("button", { name: "Options" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "RESET" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "confirm reset" }).click();

    await page.waitForTimeout(1500);
    await expect(page.getByRole("button", { name: "start using" })).toBeVisible({
      timeout: 5_000,
    });
    await expect.poll(async () => (await readStoredState(page))?.core?.init ?? false).toBe(false);
    expect(Object.keys((await readStoredState(page))?.apiKeys?.data ?? {})).toHaveLength(0);
  });

  test("protects exports with a passphrase and rejects a wrong passphrase", async ({ page }) => {
    await mockExternalApis(page);
    await seedState(page, seededState);
    await expect(page.getByText("250 USD").first()).toBeVisible({
      timeout: 20_000,
    });

    await page.getByRole("button", { name: "Options" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("export passphrase (optional)").fill("correct horse");
    await dialog.getByRole("button", { name: "generate export string" }).click();
    const exportArea = dialog.getByLabel("Exported settings string");
    await expect(exportArea).toBeVisible();
    const exported = await exportArea.inputValue();
    expect(exported).not.toContain("test-secret");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Options" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByPlaceholder("Paste your exported settings").fill(exported);
    await dialog.getByLabel("import passphrase (optional)").fill("wrong");
    await dialog.getByRole("button", { name: "import", exact: true }).click();
    await expect(dialog.getByText("Invalid import string")).toBeVisible();

    await dialog.getByLabel("import passphrase (optional)").fill("correct horse");
    await dialog.getByRole("button", { name: "import", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "confirm import" }).click();
    await expect(page.getByText("250 USD").first()).toBeVisible({
      timeout: 20_000,
    });
  });

  test("adds an exchange with credentials, validates proxy URL and deletes it", async ({
    page,
  }) => {
    await mockExternalApis(page);
    await seedState(page, {
      ...seededState,
      apiKeys: { ...seededState.apiKeys, data: {} },
    });
    await expect(page.getByRole("button", { name: "add exchange" })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole("button", { name: "add exchange" }).click();
    await page.getByLabel("exchange").selectOption("coinmate", {
      timeout: 20_000,
    });
    await page.getByLabel("public api key").fill("test-api-key");
    await page.getByLabel("private api key (secret)").fill("test-secret");
    await page.getByLabel("client ID").fill("test-uid");
    await page.getByRole("button", { name: "save" }).click();

    await expect(page.getByText("250 USD").first()).toBeVisible({
      timeout: 25_000,
    });
    await expect(page.getByRole("button", { name: "CoinMate" })).toBeVisible();
    await expect
      .poll(async () => (await readStoredState(page))?.apiKeys?.data?.coinmate?.apiKey)
      .toBe("test-api-key");

    // proxy validation rejects insecure remote URL
    await page.getByRole("button", { name: "edit" }).click();
    await page.getByLabel("enable proxy").check();
    await page.getByLabel("proxy url").fill("http://insecure.example.com/");
    await page.getByRole("button", { name: "save" }).click();
    await expect(page.getByText(/https:\/\//i).first()).toBeVisible();
    await page.getByRole("button", { name: "cancel" }).click();

    // delete exchange
    await page.getByRole("button", { name: "edit" }).click();
    await page.getByRole("button", { name: "delete" }).click();
    await expect(page.getByText(/Are you sure you want to delete/)).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "delete", exact: true }).click();
    await expect(page.getByRole("button", { name: "add exchange" })).toBeVisible();
    await expect
      .poll(async () => Object.keys((await readStoredState(page))?.apiKeys?.data ?? {}).length)
      .toBe(0);
  });
  test("passphrase-protected export rejects wrong passphrase and imports with the right one", async ({
    page,
  }) => {
    await mockExternalApis(page);
    await seedState(page, seededState);
    await expect(page.getByText("250 USD").first()).toBeVisible({
      timeout: 20_000,
    });

    await page.getByRole("button", { name: "Options" }).click();
    let dialog = page.getByRole("dialog");
    await expect(
      dialog.getByText(/without one, anyone who has the string can decrypt/i),
    ).toBeVisible();

    await dialog.getByLabel("export passphrase (optional)").fill("correct horse");
    await dialog.getByRole("button", { name: "generate export string" }).click();
    const exportArea = dialog.getByLabel("Exported settings string");
    await expect(exportArea).toBeVisible();
    const exported = await exportArea.inputValue();
    expect(exported).not.toContain("test-secret");

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await page.getByRole("button", { name: "Options" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByPlaceholder("Paste your exported settings").fill(exported);
    await dialog.getByLabel("import passphrase (optional)").fill("wrong passphrase");
    await dialog.getByRole("button", { name: "import", exact: true }).click();
    await expect(dialog.getByText("Invalid import string")).toBeVisible();

    await dialog.getByLabel("import passphrase (optional)").fill("correct horse");
    await dialog.getByRole("button", { name: "import", exact: true }).click();
    await expect(
      page.getByText("Importing new settings will rewrite all current settings."),
    ).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "confirm import" }).click();
    await expect(page.getByText("250 USD").first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole("button", { name: "CoinMate" })).toBeVisible();
  });

  test("explore demo loads sample data offline and exits back to intro", async ({ page }) => {
    const { cryptoRequests, coinmateRequests } = await mockExternalApis(page);
    await page.goto("/");

    await page.getByRole("button", { name: "explore demo" }).click();
    await expect(page).toHaveURL(/\/app\/?$/);

    await expect(page.getByText("199095 USD").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Demo data")).toBeVisible();

    await expect(page.getByRole("button", { name: "Binance" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Coinbase" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Kraken" })).toBeVisible();
    for (const symbol of ["BTC", "ETH", "SOL", "LINK", "ADA"]) {
      await expect(page.getByRole("button", { name: symbol })).toBeVisible();
    }
    await expect(page.locator("svg.recharts-surface")).toBeVisible();

    expect(cryptoRequests.length).toBe(0);
    expect(coinmateRequests.length).toBe(0);

    await page.getByRole("button", { name: "BTC" }).click();
    await expect(page.getByText("Detail")).toBeVisible();
    await expect(page.getByRole("button", { name: "back to all" })).toBeVisible();
    await page.getByRole("button", { name: "back to all" }).click();

    await page.getByRole("button", { name: "Binance" }).click();
    await expect(page.getByText("portfolio at Binance")).toBeVisible();
    await page.getByRole("button", { name: "back to all" }).click();

    await page.getByRole("tab", { name: "1W" }).click();
    await expect(page.getByText("7 days change")).toBeVisible();
    expect(cryptoRequests.length).toBe(0);
    expect(coinmateRequests.length).toBe(0);

    await page.getByRole("button", { name: "Options" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("quote currency").selectOption("EUR");
    await expect(page.getByText("183167.4 EUR").first()).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(cryptoRequests.length).toBe(0);
    expect(coinmateRequests.length).toBe(0);

    await page.reload();
    await expect(page.getByText("Demo data")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("183167.4 EUR").first()).toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => (await readStoredState(page))?.core?.mode).toBe("demo");

    await page.getByRole("button", { name: "exit demo" }).click();
    await expect(page.getByRole("button", { name: "start using" })).toBeVisible({
      timeout: 15_000,
    });
    await expect.poll(async () => (await readStoredState(page))?.core?.init ?? false).toBe(false);
    expect((await readStoredState(page))?.core?.mode).toBeUndefined();
  });

  test("chart spans the full width on mobile", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await mockExternalApis(page);
    await page.goto("/");
    await page.getByRole("button", { name: "explore demo" }).click();
    await expect(page.getByText("Demo data")).toBeVisible({ timeout: 15_000 });
    const chart = page.locator("svg.recharts-surface");
    await expect(chart).toBeVisible({ timeout: 15_000 });

    const layout = await page.evaluate(() => {
      const rect = document.querySelector("svg.recharts-surface")?.getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        chartLeft: rect?.left ?? null,
        chartRight: rect?.right ?? null,
        chartWidth: rect?.width ?? null,
      };
    });

    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewportWidth);
    expect(layout.chartLeft).toBe(0);
    expect(layout.chartRight).toBe(layout.viewportWidth);
    expect(layout.chartWidth).toBe(layout.viewportWidth);
    await context.close();
  });

  test("back to all and options are directly accessible on mobile", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await mockExternalApis(page);
    await page.goto("/");
    await page.getByRole("button", { name: "explore demo" }).click();
    await expect(page.getByText("Demo data")).toBeVisible({ timeout: 15_000 });

    await page.getByRole("button", { name: "BTC" }).click();
    await expect(page.getByText("Detail")).toBeVisible();

    await expect(page.getByRole("button", { name: "Toggle navigation menu" })).toHaveCount(0);
    await expect(page.locator("#app-navbar-menu")).toHaveCount(0);
    const optionsButton = page.getByRole("button", { name: "Options" });
    await expect(optionsButton).toBeVisible();

    const backButton = page.getByRole("button", { name: "back to all" });
    await expect(backButton).toBeVisible();
    const box = await backButton.boundingBox();
    if (!box) {
      throw new Error("back to all button has no bounding box");
    }
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    const layout = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    }));
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewportWidth);

    await backButton.click();
    await expect(page.getByText("199095 USD").first()).toBeVisible();
    await expect(backButton).toHaveCount(0);

    await optionsButton.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "settings" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await context.close();
  });
});
