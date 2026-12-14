/**
 * Proxy URLs must use HTTPS, or plain HTTP only when targeting localhost.
 * Embedded credentials are rejected so they cannot end up in storage/DOM.
 */
export const isValidProxyUrl = (value: string): boolean => {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  try {
    const url = new URL(trimmed);
    if (url.username || url.password) {
      return false;
    }
    if (url.protocol === "https:") {
      return url.hostname.length > 0;
    }
    if (url.protocol === "http:") {
      return url.hostname === "localhost" || url.hostname === "127.0.0.1";
    }
    return false;
  } catch {
    return false;
  }
};

/**
 * ccxt builds proxy requests by concatenating the proxy URL with the target
 * URL, so the stored proxy base URL must end with a slash.
 */
export const normalizeProxyUrl = (value: string): string => {
  const trimmed = value.trim();
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
};

export const sanitizeProxyUrl = (value: unknown): string | undefined => {
  if (typeof value !== "string" || !isValidProxyUrl(value)) {
    return undefined;
  }
  return normalizeProxyUrl(value);
};
