import { md5 } from "@noble/hashes/legacy.js";

const VERSION_PREFIX = "v2:";
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const PBKDF2_ITERATIONS = 310_000;
const PBKDF2_HASH = "SHA-256";
const AES_KEY_LENGTH = 256;
const AAD = new TextEncoder().encode("hodlwatch:v2");

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
};

const base64ToBytes = (base64: string): Uint8Array => {
  const normalized = base64.replace(/\s+/g, "");
  if (normalized.length === 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error("Invalid base64 ciphertext");
  }
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const concatBytes = (...parts: Uint8Array[]): Uint8Array => {
  const totalLength = parts.reduce((total, part) => total + part.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
};

const getSubtle = (): SubtleCrypto => {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto API is not available");
  }
  return subtle;
};

const serializeValue = (value: unknown): string => {
  const stringified = JSON.stringify(value);
  if (stringified === undefined) {
    throw new Error("Value cannot be serialized to JSON");
  }
  return stringified;
};

const deriveV2Key = async (
  passphrase: string,
  salt: Uint8Array,
): Promise<CryptoKey> => {
  const subtle = getSubtle();
  const keyMaterial = await subtle.importKey(
    "raw",
    textEncoder.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: PBKDF2_HASH,
    },
    keyMaterial,
    { name: "AES-GCM", length: AES_KEY_LENGTH },
    false,
    ["encrypt", "decrypt"],
  );
};

/**
 * Encrypt a value into a versioned string (PBKDF2-SHA256 + AES-256-GCM).
 */
export const encrypt = async (
  value: unknown = {},
  passphrase = "",
): Promise<string> => {
  const subtle = getSubtle();
  const plaintext = textEncoder.encode(serializeValue(value));

  const salt = new Uint8Array(SALT_LENGTH);
  const iv = new Uint8Array(IV_LENGTH);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveV2Key(passphrase, salt);
  const ciphertext = new Uint8Array(
    await subtle.encrypt(
      {
        name: "AES-GCM",
        iv: iv as BufferSource,
        additionalData: AAD as BufferSource,
      },
      key,
      plaintext as BufferSource,
    ),
  );

  return `${VERSION_PREFIX}${bytesToBase64(salt)}:${bytesToBase64(iv)}:${bytesToBase64(ciphertext)}`;
};

const decryptV2 = async (
  cipher: string,
  passphrase: string,
): Promise<string> => {
  const parts = cipher.slice(VERSION_PREFIX.length).split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid ciphertext format");
  }
  const [saltPart, ivPart, cipherPart] = parts;
  const salt = base64ToBytes(saltPart);
  const iv = base64ToBytes(ivPart);
  const ciphertext = base64ToBytes(cipherPart);

  if (
    salt.length !== SALT_LENGTH ||
    iv.length !== IV_LENGTH ||
    ciphertext.length < 16
  ) {
    throw new Error("Invalid ciphertext parameters");
  }

  const subtle = getSubtle();
  const key = await deriveV2Key(passphrase, salt);
  let plaintext: ArrayBuffer;
  try {
    plaintext = await subtle.decrypt(
      {
        name: "AES-GCM",
        iv: iv as BufferSource,
        additionalData: AAD as BufferSource,
      },
      key,
      ciphertext as BufferSource,
    );
  } catch {
    throw new Error(
      "Unable to decrypt: wrong passphrase or corrupted ciphertext",
    );
  }

  return textDecoder.decode(plaintext);
};

/**
 * Legacy CryptoJS-compatible OpenSSL EVP_BytesToKey using MD5 (1 iteration).
 */
const evpBytesToKey = (
  passphrase: Uint8Array,
  salt: Uint8Array,
  keyAndIvLength: number,
): Uint8Array => {
  const derived = new Uint8Array(keyAndIvLength);
  let previous = new Uint8Array(0);
  let offset = 0;
  while (offset < keyAndIvLength) {
    const block = md5(concatBytes(previous, passphrase, salt));
    previous = block;
    const copyLength = Math.min(block.length, keyAndIvLength - offset);
    derived.set(block.subarray(0, copyLength), offset);
    offset += copyLength;
  }
  return derived;
};

const LEGACY_SALTED_MAGIC = new Uint8Array([
  0x53, 0x61, 0x6c, 0x74, 0x65, 0x64, 0x5f, 0x5f,
]);

const decryptLegacy = async (
  cipher: string,
  passphrase: string,
): Promise<string> => {
  const raw = base64ToBytes(cipher);
  if (raw.length < LEGACY_SALTED_MAGIC.length + 8 + 16) {
    throw new Error("Invalid legacy ciphertext");
  }
  for (let i = 0; i < LEGACY_SALTED_MAGIC.length; i += 1) {
    if (raw[i] !== LEGACY_SALTED_MAGIC[i]) {
      throw new Error("Invalid legacy ciphertext header");
    }
  }

  const salt = raw.slice(
    LEGACY_SALTED_MAGIC.length,
    LEGACY_SALTED_MAGIC.length + 8,
  );
  const ciphertext = raw.slice(LEGACY_SALTED_MAGIC.length + 8);
  const keyAndIv = evpBytesToKey(textEncoder.encode(passphrase), salt, 48);
  const keyBytes = keyAndIv.slice(0, 32);
  const iv = keyAndIv.slice(32, 48);

  const subtle = getSubtle();
  const key = await subtle.importKey(
    "raw",
    keyBytes as BufferSource,
    { name: "AES-CBC", length: AES_KEY_LENGTH },
    false,
    ["decrypt"],
  );

  let plaintext: ArrayBuffer;
  try {
    plaintext = await subtle.decrypt(
      { name: "AES-CBC", iv: iv as BufferSource },
      key,
      ciphertext as BufferSource,
    );
  } catch {
    throw new Error(
      "Unable to decrypt: wrong passphrase or corrupted ciphertext",
    );
  }

  return textDecoder.decode(plaintext);
};

/**
 * Decrypt a value produced by the current format or by the legacy CryptoJS format.
 */
export const decrypt = async (
  cipher: string,
  passphrase = "",
): Promise<unknown> => {
  if (typeof cipher !== "string" || cipher.length === 0) {
    throw new Error("Ciphertext must be a non-empty string");
  }

  const plaintext = cipher.startsWith(VERSION_PREFIX)
    ? await decryptV2(cipher, passphrase)
    : await decryptLegacy(cipher, passphrase);

  try {
    return JSON.parse(plaintext) as unknown;
  } catch {
    throw new Error("Decrypted payload is not valid JSON");
  }
};

const cryptoService = {
  encrypt,
  decrypt,
};

export default cryptoService;
