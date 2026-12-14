import { beforeEach, describe, expect, test } from "vitest";
import { encrypt, decrypt } from "@/lib/crypto";
import {
  clearStorage,
  exportStoreData,
  importStoreData,
  isStringValidExport,
  loadState,
  saveState,
} from "@/lib/localStorage";
import { getInitializedCoreState } from "@/lib/coreDefaults";

describe("localStorage", () => {
  beforeEach(() => {
    clearStorage();
  });

  test("should validate import string", async () => {
    const testState = {
      core: {},
      apiKeys: {},
    };

    const encrypted = await encrypt(testState);

    await expect(isStringValidExport(encrypted)).resolves.toBe(true);
  });

  test("should validate import string as invalid", async () => {
    const testState = {
      bla: {},
      core: {},
    };

    const encrypted = await encrypt(testState);

    await expect(isStringValidExport(encrypted)).resolves.toBe(false);
  });

  test("should validate import string as invalid when apiKeys is not a plain object", async () => {
    for (const apiKeys of [null, [], "str", 1]) {
      const encrypted = await encrypt({ apiKeys });
      await expect(isStringValidExport(encrypted)).resolves.toBe(false);
    }
    const encrypted = await encrypt(null);
    await expect(isStringValidExport(encrypted)).resolves.toBe(false);
    await expect(isStringValidExport("garbage")).resolves.toBe(false);
  });

  test("should persist state in localstorage", () => {
    saveState({ ahoj: "a" });

    expect(global.localStorage).toHaveProperty("state");
  });

  test("should clear state in localstorage", () => {
    saveState({ ahoj: "a" });

    clearStorage();

    expect(global.localStorage).not.toHaveProperty("state");
  });

  test("should load state from localstorage", () => {
    const testState = {
      core: {
        ahoj: "cau",
      },
      values: [1, 2, 43],
    };

    saveState(testState);

    const loaded = loadState();

    expect(loaded).toEqual(testState);
  });

  test("should return undefined for missing or invalid state", () => {
    expect(loadState()).toBeUndefined();
    localStorage.setItem("state", "{invalid");
    expect(loadState()).toBeUndefined();
  });

  test("should import encrypted string state", async () => {
    const testState = {
      core: {},
      apiKeys: {},
    };

    const resultState = {
      core: getInitializedCoreState(),
      apiKeys: {},
    };

    const encrypted = await encrypt(testState);
    await expect(importStoreData(encrypted)).resolves.toBe(true);

    expect(loadState()).toEqual(resultState);
  });

  test("should omit irrelevant properties from imported string state", async () => {
    const testState = {
      core: {},
      apiKeys: {},
      bla: 2,
    };

    const encrypted = await encrypt(testState);
    await expect(importStoreData(encrypted)).resolves.toBe(true);

    expect(loadState()).not.toHaveProperty("bla");
  });

  test("should import with passphrase and legacy CryptoJS export", async () => {
    const legacyExport =
      "U2FsdGVkX18AESIzRFVmd71AdGJoT26TTV4Am9vwlaQ314ksGsFSJMBy7sX0M52/Yl+MSeTQnez65mM//NeHhzeCj97DnlQXwUM2sFLY+DZcVgmg39FqjPSJgSPdzOLIlGQTQR7mbZfeJgytPPRTUw==";

    await expect(
      importStoreData(legacyExport, "legacy-passphrase"),
    ).resolves.toBe(true);
    expect(loadState()).toEqual({
      core: getInitializedCoreState(),
      apiKeys: {
        binance: {
          exchangeId: "binance",
          apiKey: "legacy-key",
          secret: "legacy-secret",
        },
      },
    });
  });

  test("should export encrypted store values from localStorage", async () => {
    const testState = {
      core: {},
      apiKeys: { exchange: { bla: 1 } },
    };

    saveState(testState);
    const exported = await exportStoreData();

    await expect(decrypt(exported)).resolves.toEqual({
      apiKeys: { exchange: { bla: 1 } },
    });
  });

  test("should omit irrelevant values from exported state", async () => {
    const testState = {
      core: {},
      apiKeys: {},
      bla: 4,
      ble: {},
    };

    saveState(testState);
    const exported = await exportStoreData();
    const decrypted = await decrypt(exported);

    expect(decrypted).not.toHaveProperty("bla");
    expect(decrypted).not.toHaveProperty("ble");
    expect(decrypted).not.toHaveProperty("core");
  });

  test("should export safely when no state exists", async () => {
    const exported = await exportStoreData();
    await expect(decrypt(exported)).resolves.toEqual({ apiKeys: {} });
  });

  test("should reject invalid import shapes without changing storage", async () => {
    const original = { core: { init: true }, apiKeys: { keep: true } };
    saveState(original);

    const invalidPayloads = [
      null,
      25,
      "string",
      [],
      { core: {} },
      { apiKeys: null },
      { apiKeys: [] },
      { apiKeys: "nope" },
    ];

    for (const payload of invalidPayloads) {
      const encrypted = await encrypt(payload);
      await expect(importStoreData(encrypted)).resolves.toBe(false);
    }

    await expect(importStoreData("not-valid-cipher")).resolves.toBe(false);
    const cipher = await encrypt({ apiKeys: {} }, "secret");
    await expect(importStoreData(cipher, "wrong")).resolves.toBe(false);

    expect(loadState()).toEqual(original);
  });

  test("should sanitize imported credentials and strip prototype pollution keys", async () => {
    const malicious = JSON.parse(
      '{"core":{"evil":true},"extra":"ignored","apiKeys":{"__proto__":{"polluted":true},"constructor":{"apiKey":"bad"},"prototype":{"secret":"bad"},"binance":{"exchangeId":"binance","apiKey":"key","secret":"sec","uid":"u","password":"p","proxy":"https://proxy.example","evil":"drop","nested":{"x":1},"__proto__":{"polluted":true},"constructor":"bad","prototype":"bad"},"badEntry":"not-an-object"}}',
    ) as unknown;

    const encrypted = await encrypt(malicious, "pass");
    await expect(importStoreData(encrypted, "pass")).resolves.toBe(true);

    const state = loadState();
    expect(state).toEqual({
      core: getInitializedCoreState(),
      apiKeys: {
        binance: {
          exchangeId: "binance",
          apiKey: "key",
          secret: "sec",
          uid: "u",
          password: "p",
          proxy: "https://proxy.example/",
        },
      },
    });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(state).not.toHaveProperty("extra");
  });

  test("should sanitize imported legacy apiKeys state shape", async () => {
    const imported = JSON.parse(
      '{"apiKeys":{"useGlobalApiProxy":true,"globalProxyUrl":"https://proxy.example","ignored":"x","__proto__":{"polluted":true},"data":{"__proto__":{"polluted":true},"binance":{"exchangeId":"binance","apiKey":"key","extra":"drop"},"bad":42}}}',
    ) as unknown;

    const encrypted = await encrypt(imported);
    await expect(importStoreData(encrypted)).resolves.toBe(true);

    expect(loadState()).toEqual({
      core: getInitializedCoreState(),
      apiKeys: {
        useGlobalApiProxy: true,
        globalProxyUrl: "https://proxy.example/",
        data: {
          binance: {
            exchangeId: "binance",
            apiKey: "key",
          },
        },
      },
    });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
