import { describe, expect, test } from "vite-plus/test";
import { decrypt, encrypt } from "@/lib/crypto";

const legacyPassphrase = "legacy-passphrase";
const legacyFixture =
  "U2FsdGVkX18AESIzRFVmd71AdGJoT26TTV4Am9vwlaQ314ksGsFSJMBy7sX0M52/Yl+MSeTQnez65mM//NeHhzeCj97DnlQXwUM2sFLY+DZcVgmg39FqjPSJgSPdzOLIlGQTQR7mbZfeJgytPPRTUw==";
const legacyEmptyPassphraseFixture = "U2FsdGVkX1+hssPU5fYHGNGTKMTU6Zwxdh4iRvleHFs=";

describe("crypto", () => {
  test("should encrypt and decrypt to the same value", async () => {
    const passphrase = "password";
    const testObject = {
      value1: 4,
      value3: {
        xx: 3,
        yy: [3, 4, 5, 66, "a"],
      },
    };

    const cipher = await encrypt(testObject, passphrase);
    const newObject = await decrypt(cipher, passphrase);

    expect(newObject).toEqual(testObject);
  });

  test("should encrypt and decrypt using no password", async () => {
    const testObject = {
      value1: 4,
      value3: {
        xx: 3,
        yy: [3, 4, 5, 66, "a"],
      },
    };

    const cipher = await encrypt(testObject);
    const newObject = await decrypt(cipher);

    expect(newObject).toEqual(testObject);
  });

  test("should encrypt/decrypt non-object value", async () => {
    const passphrase = "password";
    const testObject = 25;

    const cipher = await encrypt(testObject, passphrase);
    const newObject = await decrypt(cipher, passphrase);

    expect(newObject).toEqual(testObject);
  });

  test("should encrypt/decrypt string, boolean and empty string primitives", async () => {
    for (const value of ["hello", "", true, false, 0]) {
      const cipher = await encrypt(value, "pass");
      await expect(decrypt(cipher, "pass")).resolves.toBe(value);
    }
  });

  test("should encrypt/decrypt empty value", async () => {
    const passphrase = "password";
    const testObject = null;

    const cipher = await encrypt(testObject, passphrase);
    const newObject = await decrypt(cipher, passphrase);

    expect(newObject).toEqual(testObject);
  });

  test("should use versioned format with random salt and iv", async () => {
    const first = await encrypt({ a: 1 }, "pass");
    const second = await encrypt({ a: 1 }, "pass");

    expect(first.startsWith("v2:")).toBe(true);
    expect(second.startsWith("v2:")).toBe(true);
    expect(first).not.toBe(second);
    await expect(decrypt(first, "pass")).resolves.toEqual({ a: 1 });
    await expect(decrypt(second, "pass")).resolves.toEqual({ a: 1 });
  });

  test("should fail to decrypt with wrong passphrase", async () => {
    const cipher = await encrypt({ secret: "value" }, "right-passphrase");
    await expect(decrypt(cipher, "wrong-passphrase")).rejects.toThrow();
    await expect(decrypt(cipher)).rejects.toThrow();
  });

  test("should fail on tampered ciphertext", async () => {
    const cipher = await encrypt({ secret: "value" }, "pass");
    const parts = cipher.split(":");
    const bytes = Uint8Array.from(atob(parts[3]), (char) => char.charCodeAt(0));
    bytes[0] ^= 0xff;
    parts[3] = btoa(String.fromCharCode(...bytes));
    await expect(decrypt(parts.join(":"), "pass")).rejects.toThrow();
  });

  test("should fail on malformed ciphertext", async () => {
    await expect(decrypt("")).rejects.toThrow();
    await expect(decrypt("v2:bad")).rejects.toThrow();
    await expect(decrypt("not-base64!!")).rejects.toThrow();
    await expect(decrypt("v2:a:b:c")).rejects.toThrow();
  });

  test("should decrypt legacy CryptoJS AES passphrase fixture", async () => {
    const decrypted = await decrypt(legacyFixture, legacyPassphrase);
    expect(decrypted).toEqual({
      apiKeys: {
        binance: {
          exchangeId: "binance",
          apiKey: "legacy-key",
          secret: "legacy-secret",
        },
      },
    });
  });

  test("should decrypt legacy CryptoJS fixture with empty passphrase", async () => {
    await expect(decrypt(legacyEmptyPassphraseFixture)).resolves.toEqual({
      value1: 4,
    });
  });

  test("should reject legacy fixture with wrong passphrase", async () => {
    await expect(decrypt(legacyFixture, "wrong")).rejects.toThrow();
  });
});
