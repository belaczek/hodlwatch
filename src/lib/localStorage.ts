import { getInitializedCoreState } from "@/lib/coreDefaults";
import { decrypt, encrypt } from "@/lib/crypto";
import { sanitizeProxyUrl } from "@/lib/proxyUrl";

const STATE_KEY = "state";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const ALLOWED_CREDENTIAL_FIELDS = [
  "exchangeId",
  "apiKey",
  "secret",
  "uid",
  "password",
  "proxy",
] as const;

type Primitive = string | number | boolean | null;

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const isPrimitive = (value: unknown): value is Primitive =>
  value === null ||
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean";

const hasOwn = (object: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(object, key);

const setSafeProperty = (
  target: Record<string, unknown>,
  key: string,
  value: unknown,
): void => {
  if (FORBIDDEN_KEYS.has(key)) {
    return;
  }
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
};

const sanitizeCredential = (
  value: unknown,
): Record<string, Primitive> | null => {
  if (!isPlainObject(value)) {
    return null;
  }
  const sanitized: Record<string, Primitive> = {};
  for (const field of ALLOWED_CREDENTIAL_FIELDS) {
    if (!hasOwn(value, field)) {
      continue;
    }
    const fieldValue = value[field];
    if (field === "proxy") {
      const proxy = sanitizeProxyUrl(fieldValue);
      if (proxy) {
        setSafeProperty(sanitized, field, proxy);
      }
      continue;
    }
    if (isPrimitive(fieldValue)) {
      setSafeProperty(sanitized, field, fieldValue);
    }
  }
  return sanitized;
};

const sanitizeCredentialMap = (
  input: Record<string, unknown>,
): Record<string, unknown> => {
  const sanitized: Record<string, unknown> = {};
  for (const key of Object.keys(input)) {
    if (FORBIDDEN_KEYS.has(key)) {
      continue;
    }
    const credentials = sanitizeCredential(input[key]);
    if (!credentials) {
      continue;
    }
    setSafeProperty(sanitized, key, credentials);
  }
  return sanitized;
};

const sanitizeApiKeys = (
  apiKeys: Record<string, unknown>,
): Record<string, unknown> => {
  // Legacy persisted apiKeys state: { useGlobalApiProxy, globalProxyUrl, data: { [exchangeId]: credentials } }
  if (isPlainObject(apiKeys.data)) {
    const sanitized: Record<string, unknown> = {};
    if (typeof apiKeys.useGlobalApiProxy === "boolean") {
      setSafeProperty(
        sanitized,
        "useGlobalApiProxy",
        apiKeys.useGlobalApiProxy,
      );
    }
    const globalProxyUrl = sanitizeProxyUrl(apiKeys.globalProxyUrl);
    if (globalProxyUrl) {
      setSafeProperty(sanitized, "globalProxyUrl", globalProxyUrl);
    }
    setSafeProperty(sanitized, "data", sanitizeCredentialMap(apiKeys.data));
    return sanitized;
  }

  // Older / plain shape: { [exchangeId]: credentials }
  return sanitizeCredentialMap(apiKeys);
};

type ValidExport = Record<string, unknown> & {
  apiKeys: Record<string, unknown>;
};

const isValidExportShape = (value: unknown): value is ValidExport =>
  isPlainObject(value) && isPlainObject(value.apiKeys);

/**
 * Load state from storage
 */
export const loadState = (): unknown => {
  if (typeof window === "undefined") {
    return undefined;
  }
  try {
    const serializedState = window.localStorage.getItem(STATE_KEY);
    if (serializedState === null) {
      return undefined;
    }
    return JSON.parse(serializedState) as unknown;
  } catch {
    return undefined;
  }
};

/**
 * Persist state in localStorage
 */
export const saveState = (state: unknown): void => {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const serializedState = JSON.stringify(state);
    if (serializedState === undefined) {
      return;
    }
    window.localStorage.setItem(STATE_KEY, serializedState);
  } catch {
    // Ignore storage and serialization failures.
  }
};

export const clearStorage = (): void => {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(STATE_KEY);
  } catch {
    // Ignore storage failures.
  }
};

/**
 * Check if a string is valid to import as a state
 */
export const isStringValidExport = async (
  value: string,
  passphrase = "",
): Promise<boolean> => {
  try {
    const decrypted = await decrypt(value, passphrase);
    return isValidExportShape(decrypted);
  } catch {
    return false;
  }
};

/**
 * Import state into localStorage
 */
export const importStoreData = async (
  value: string,
  passphrase = "",
): Promise<boolean> => {
  try {
    const decrypted = await decrypt(value, passphrase);
    if (!isValidExportShape(decrypted)) {
      return false;
    }

    const sanitizedApiKeys = sanitizeApiKeys(decrypted.apiKeys);
    saveState({
      core: getInitializedCoreState(),
      apiKeys: sanitizedApiKeys,
    });
    return true;
  } catch {
    return false;
  }
};

/**
 * Export current app state into an encrypted string
 */
export const exportStoreData = async (passphrase = ""): Promise<string> => {
  const stored = loadState();
  const apiKeys =
    isPlainObject(stored) && isPlainObject(stored.apiKeys)
      ? stored.apiKeys
      : {};
  return encrypt({ apiKeys }, passphrase);
};

const storageService = {
  saveState,
  loadState,
  clearStorage,
  importStoreData,
  isStringValidExport,
  exportStoreData,
};

export default storageService;
