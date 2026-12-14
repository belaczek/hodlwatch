import http from "node:http";
import https from "node:https";
import { lookup as dnsLookup } from "node:dns/promises";
import net from "node:net";
import { resolve as resolvePath } from "node:path";
import { pathToFileURL } from "node:url";

export const DEFAULT_ALLOWED_ORIGINS = Object.freeze([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://hodl.watch",
]);

const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 8080;
const DEFAULT_MAX_REQUEST_BODY_BYTES = 1024 * 1024;
const DEFAULT_MAX_RESPONSE_BYTES = 10 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_REQUEST_URL_LENGTH = 16_384;
const MAX_TARGET_URL_LENGTH = 8_192;
const ALLOWED_METHODS = new Set(["GET", "POST", "OPTIONS"]);
const UPSTREAM_METHODS = new Set(["GET", "POST"]);

export class ProxyError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.name = "ProxyError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function hasControlOrWhitespace(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

export function parseTargetUrl(input, options = {}) {
  const allowHttp = options.allowHttp === true;

  if (
    typeof input !== "string" ||
    input.length === 0 ||
    input.length > MAX_REQUEST_URL_LENGTH
  ) {
    throw new ProxyError(400, "invalid_target", "Invalid target URL");
  }

  if (!input.startsWith("/") || input.startsWith("//")) {
    throw new ProxyError(
      400,
      "invalid_target",
      "Target URL must be supplied as /<absolute-url>",
    );
  }

  let candidate = input.slice(1);

  if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    try {
      candidate = decodeURIComponent(candidate);
    } catch {
      throw new ProxyError(400, "invalid_target", "Invalid URL encoding");
    }
  }

  if (
    candidate.length === 0 ||
    candidate.length > MAX_TARGET_URL_LENGTH ||
    hasControlOrWhitespace(candidate)
  ) {
    throw new ProxyError(400, "invalid_target", "Invalid target URL");
  }

  let target;
  try {
    target = new URL(candidate);
  } catch {
    throw new ProxyError(400, "invalid_target", "Invalid target URL");
  }

  if (
    target.protocol !== "https:" &&
    !(allowHttp && target.protocol === "http:")
  ) {
    throw new ProxyError(
      403,
      "scheme_not_allowed",
      "Only https targets are allowed",
    );
  }

  if (!target.hostname) {
    throw new ProxyError(400, "invalid_target", "Invalid target URL");
  }

  if (target.port && Number(target.port) < 1) {
    throw new ProxyError(400, "invalid_target", "Invalid target port");
  }

  const authority =
    /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i.exec(candidate)?.[1] ?? "";
  if (
    target.username !== "" ||
    target.password !== "" ||
    authority.includes("@")
  ) {
    throw new ProxyError(
      400,
      "credentials_not_allowed",
      "Credentials in target URL are not allowed",
    );
  }

  target.hash = "";
  return target;
}

function parseIPv4(value) {
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    result = result * 256 + octet;
  }
  return result >>> 0;
}

const BLOCKED_IPV4_RANGES = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
].map(([base, prefix]) => ({
  base: parseIPv4(base),
  mask: prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0,
}));

function ipv4InRange(value, range) {
  return (value & range.mask) >>> 0 === (range.base & range.mask) >>> 0;
}

function parseIPv6Bytes(value) {
  let input = value.trim().toLowerCase();
  if (input.startsWith("[") && input.endsWith("]")) {
    input = input.slice(1, -1);
  }
  const zoneIndex = input.indexOf("%");
  if (zoneIndex !== -1) input = input.slice(0, zoneIndex);
  if (input.length === 0 || net.isIP(input) !== 6) return null;

  if (input.includes(".")) {
    const lastColon = input.lastIndexOf(":");
    if (lastColon === -1) return null;
    const embedded = parseIPv4(input.slice(lastColon + 1));
    if (embedded === null) return null;
    const high = ((embedded >>> 16) & 0xffff).toString(16);
    const low = (embedded & 0xffff).toString(16);
    input = `${input.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const halves = input.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves[1] ? halves[1].split(":") : [];

  let groups;
  if (halves.length === 2) {
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...Array(missing).fill("0"), ...right];
  } else {
    if (left.length !== 8) return null;
    groups = left;
  }

  const bytes = new Uint8Array(16);
  for (let i = 0; i < 8; i += 1) {
    const group = groups[i];
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    const number = Number.parseInt(group, 16);
    bytes[i * 2] = (number >> 8) & 0xff;
    bytes[i * 2 + 1] = number & 0xff;
  }
  return bytes;
}

function bytesMatchPrefix(bytes, prefix) {
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

function bytesAreZero(bytes, start, end) {
  for (let i = start; i < end; i += 1) {
    if (bytes[i] !== 0) return false;
  }
  return true;
}

function ipv4FromBytes(bytes, offset) {
  return `${bytes[offset]}.${bytes[offset + 1]}.${bytes[offset + 2]}.${bytes[offset + 3]}`;
}

export function isBlockedIp(ip) {
  if (typeof ip !== "string") return true;

  let value = ip.trim();
  if (value.startsWith("[") && value.endsWith("]")) {
    value = value.slice(1, -1);
  }
  const zoneIndex = value.indexOf("%");
  if (zoneIndex !== -1) value = value.slice(0, zoneIndex);

  const family = net.isIP(value);
  if (family === 4) {
    const parsed = parseIPv4(value);
    if (parsed === null) return true;
    return BLOCKED_IPV4_RANGES.some((range) => ipv4InRange(parsed, range));
  }

  if (family === 6) {
    const bytes = parseIPv6Bytes(value);
    if (!bytes) return true;

    if (bytesAreZero(bytes, 0, 16)) return true;
    if (bytesAreZero(bytes, 0, 15) && bytes[15] === 1) return true;

    if (
      bytesAreZero(bytes, 0, 10) &&
      bytes[10] === 0xff &&
      bytes[11] === 0xff
    ) {
      return isBlockedIp(ipv4FromBytes(bytes, 12));
    }

    // IPv4-compatible (::/96), NAT64 (64:ff9b::/96 and 64:ff9b:1::/48),
    // 6to4 (2002::/16), and Teredo (2001::/32) are blocked entirely.
    if (bytesAreZero(bytes, 0, 12)) return true;
    if (bytesMatchPrefix(bytes, [0x00, 0x64, 0xff, 0x9b])) return true;
    if (bytesMatchPrefix(bytes, [0x20, 0x02])) return true;
    if (bytesMatchPrefix(bytes, [0x20, 0x01, 0x00, 0x00])) return true;

    // Unique local (fc00::/7).
    if ((bytes[0] & 0xfe) === 0xfc) return true;
    // Link-local (fe80::/10).
    if (bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0x80) return true;
    // Deprecated site-local (fec0::/10).
    if (bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0xc0) return true;
    // Multicast (ff00::/8).
    if (bytes[0] === 0xff) return true;

    // Documentation (2001:db8::/32), benchmarking (2001:2::/48),
    // discard (100::/64).
    if (bytesMatchPrefix(bytes, [0x20, 0x01, 0x0d, 0xb8])) return true;
    if (bytesMatchPrefix(bytes, [0x20, 0x01, 0x00, 0x02, 0x00, 0x00])) {
      return true;
    }
    if (bytesMatchPrefix(bytes, [0x01, 0x00]) && bytesAreZero(bytes, 2, 8)) {
      return true;
    }

    return false;
  }

  return true;
}

function normalizeHostname(hostname) {
  let value = String(hostname ?? "")
    .trim()
    .toLowerCase();
  if (value.startsWith("[") && value.endsWith("]")) {
    value = value.slice(1, -1);
  }
  while (value.endsWith(".")) value = value.slice(0, -1);
  return value;
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "instance-data.ec2.internal",
]);

const BLOCKED_HOST_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".home.arpa",
  ".lan",
];

export function isBlockedHostname(hostname) {
  const value = normalizeHostname(hostname);
  if (!value) return true;
  if (BLOCKED_HOSTNAMES.has(value)) return true;
  return BLOCKED_HOST_SUFFIXES.some((suffix) => value.endsWith(suffix));
}

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

const STRIPPED_REQUEST_HEADERS = new Set([
  ...HOP_BY_HOP_HEADERS,
  "accept-encoding",
  "content-length",
  "cookie",
  "expect",
  "forwarded",
  "host",
  "origin",
  "referer",
  "set-cookie",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
]);

const STRIPPED_RESPONSE_HEADERS = new Set([
  ...HOP_BY_HOP_HEADERS,
  "set-cookie",
]);

function connectionTokens(headers) {
  const raw = headers.connection ?? headers["proxy-connection"];
  const values = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const tokens = new Set();
  for (const value of values) {
    for (const token of String(value).split(",")) {
      const normalized = token.trim().toLowerCase();
      if (normalized) tokens.add(normalized);
    }
  }
  return tokens;
}

function copyHeaders(headers) {
  const result = {};
  if (!headers || typeof headers !== "object") return result;
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    const lower = name.toLowerCase();
    result[lower] = Array.isArray(value)
      ? value.map((entry) => String(entry))
      : String(value);
  }
  return result;
}

export function filterRequestHeaders(headers) {
  if (!headers || typeof headers !== "object") return {};
  const dropped = new Set([
    ...STRIPPED_REQUEST_HEADERS,
    ...connectionTokens(headers),
  ]);
  const result = {};
  for (const [name, value] of Object.entries(copyHeaders(headers))) {
    if (dropped.has(name)) continue;
    result[name] = value;
  }
  return result;
}

export function filterResponseHeaders(headers) {
  if (!headers || typeof headers !== "object") return {};
  const dropped = new Set([
    ...STRIPPED_RESPONSE_HEADERS,
    ...connectionTokens(headers),
  ]);
  const result = {};
  for (const [name, value] of Object.entries(copyHeaders(headers))) {
    if (dropped.has(name)) continue;
    if (name.startsWith("access-control-")) continue;
    result[name] = value;
  }
  return result;
}

function normalizeOrigin(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
      return null;
    if (parsed.origin === "null") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function parseAllowedOrigins(value) {
  if (Array.isArray(value)) {
    return value
      .map((entry) => normalizeOrigin(entry))
      .filter((entry) => entry !== null);
  }
  if (typeof value === "string") {
    const parsed = value
      .split(",")
      .map((entry) => normalizeOrigin(entry))
      .filter((entry) => entry !== null);
    if (parsed.length > 0) return parsed;
  }
  return [...DEFAULT_ALLOWED_ORIGINS];
}

function parsePositiveInt(raw, fallback) {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return fallback;
  }
  const parsed = Number(String(raw).trim());
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parsePort(raw) {
  const parsed = Number(String(raw ?? "").trim());
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535
    ? parsed
    : DEFAULT_PORT;
}

function parseBool(raw) {
  return ["1", "true", "yes", "on"].includes(
    String(raw ?? "")
      .trim()
      .toLowerCase(),
  );
}

function createBaseResponseHeaders(origin) {
  const headers = {
    "cache-control": "no-store",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    vary: "Origin",
  };
  if (origin) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-expose-headers"] = "*";
  }
  return headers;
}

function sendError(req, res, status, code, message, options = {}) {
  if (res.headersSent || res.writableEnded) {
    if (!res.destroyed) res.destroy();
    return;
  }
  if (req && !req.readableEnded) req.resume();
  const payload = JSON.stringify({ error: { code, message } });
  const headers = {
    ...createBaseResponseHeaders(options.origin ?? null),
    "content-type": "application/json; charset=utf-8",
    "content-length": String(Buffer.byteLength(payload)),
    ...(options.headers ?? {}),
  };
  if (options.close) headers.connection = "close";
  res.writeHead(status, headers);
  res.end(payload);
}

async function resolveTargetAddresses(target, lookupFn) {
  const hostname = normalizeHostname(target.hostname);
  if (isBlockedHostname(hostname)) {
    throw new ProxyError(403, "blocked_target", "Target host is not allowed");
  }

  const literalFamily = net.isIP(hostname);
  if (literalFamily !== 0) {
    if (isBlockedIp(hostname)) {
      throw new ProxyError(
        403,
        "blocked_target",
        "Target address is not allowed",
      );
    }
    return [{ address: hostname, family: literalFamily }];
  }

  let resolved;
  try {
    resolved = await lookupFn(hostname, { all: true, verbatim: true });
  } catch {
    throw new ProxyError(
      502,
      "dns_resolution_failed",
      "Target host could not be resolved",
    );
  }

  const list = Array.isArray(resolved)
    ? resolved
    : resolved &&
        typeof resolved === "object" &&
        typeof resolved.address === "string"
      ? [resolved]
      : [];

  if (list.length === 0) {
    throw new ProxyError(
      502,
      "dns_resolution_failed",
      "Target host could not be resolved",
    );
  }

  const addresses = [];
  for (const entry of list) {
    if (!entry || typeof entry.address !== "string") {
      throw new ProxyError(
        502,
        "dns_resolution_failed",
        "Target host could not be resolved",
      );
    }
    const family =
      entry.family === 4 || entry.family === 6
        ? entry.family
        : net.isIP(entry.address);
    if (family !== 4 && family !== 6) {
      throw new ProxyError(
        502,
        "dns_resolution_failed",
        "Target host could not be resolved",
      );
    }
    if (isBlockedIp(entry.address)) {
      throw new ProxyError(
        403,
        "blocked_target",
        "Target address is not allowed",
      );
    }
    addresses.push({ address: entry.address, family });
  }
  return addresses;
}

function createPinnedLookup(addresses) {
  return (_hostname, options, callback) => {
    let lookupOptions = options;
    let done = callback;
    if (typeof lookupOptions === "function") {
      done = lookupOptions;
      lookupOptions = {};
    }
    if (lookupOptions && lookupOptions.all) {
      done(
        null,
        addresses.map((entry) => ({
          address: entry.address,
          family: entry.family,
        })),
      );
      return;
    }
    done(null, addresses[0].address, addresses[0].family);
  };
}

function readRequestBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;

    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    req.on("data", (chunk) => {
      if (settled) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.length;
      if (size > maxBytes) {
        chunks.length = 0;
        fail(
          new ProxyError(
            413,
            "request_too_large",
            "Request body exceeds size limit",
          ),
        );
        return;
      }
      chunks.push(buffer);
    });

    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });

    req.on("aborted", () => {
      fail(new ProxyError(400, "request_aborted", "Request aborted"));
    });

    req.on("error", () => {
      fail(new ProxyError(400, "request_error", "Request error"));
    });
  });
}

function firstHeaderValue(value) {
  if (Array.isArray(value)) return value[0];
  return value;
}

function proxyTarget(req, res, target, addresses, body, allowedOrigin, config) {
  return new Promise((resolve) => {
    let finished = false;
    let upstreamReq;
    let timer;
    const controller = new AbortController();

    const clearTimer = () => {
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    };

    const fail = (status, code, message) => {
      if (finished) return;
      finished = true;
      clearTimer();
      if (upstreamReq && !upstreamReq.destroyed) {
        try {
          upstreamReq.destroy();
        } catch {
          // ignore destroy errors
        }
      }
      if (!res.headersSent && !res.writableEnded) {
        sendError(req, res, status, code, message, { origin: allowedOrigin });
      } else if (!res.destroyed) {
        res.destroy();
      }
      resolve();
    };

    timer = setTimeout(() => {
      try {
        controller.abort();
      } catch {
        // ignore abort errors
      }
      fail(504, "upstream_timeout", "Upstream request timed out");
    }, config.timeoutMs);
    if (typeof timer.unref === "function") timer.unref();

    const hostname = normalizeHostname(target.hostname);
    const isHttps = target.protocol === "https:";
    const port = target.port ? Number(target.port) : isHttps ? 443 : 80;
    const headers = filterRequestHeaders(req.headers);
    if (body !== null) headers["content-length"] = String(body.length);
    headers.host = target.host;

    const requestOptions = {
      protocol: target.protocol,
      hostname,
      port,
      path: `${target.pathname}${target.search}`,
      method: req.method,
      headers,
      agent: false,
      signal: controller.signal,
      lookup: createPinnedLookup(addresses),
    };
    if (isHttps && net.isIP(hostname) === 0) {
      requestOptions.servername = hostname;
    }

    const onResponse = (upstreamRes) => {
      if (finished) {
        upstreamRes.destroy?.();
        return;
      }

      const statusCode = upstreamRes.statusCode ?? 502;
      const upstreamHeaders = upstreamRes.headers ?? {};
      if (
        (statusCode >= 300 && statusCode < 400) ||
        upstreamHeaders.location !== undefined
      ) {
        upstreamRes.destroy?.();
        fail(502, "redirect_blocked", "Upstream redirects are not allowed");
        return;
      }

      const declaredLength = firstHeaderValue(
        upstreamHeaders["content-length"],
      );
      if (declaredLength !== undefined) {
        const parsedLength = Number(declaredLength);
        if (
          Number.isFinite(parsedLength) &&
          parsedLength > config.maxResponseBytes
        ) {
          upstreamRes.destroy?.();
          fail(
            502,
            "response_too_large",
            "Upstream response exceeds size limit",
          );
          return;
        }
      }

      const responseHeaders = {
        ...filterResponseHeaders(upstreamHeaders),
        ...createBaseResponseHeaders(allowedOrigin),
      };
      res.writeHead(statusCode, responseHeaders);

      let receivedBytes = 0;
      upstreamRes.on("data", (chunk) => {
        if (finished) return;
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        receivedBytes += buffer.length;
        if (receivedBytes > config.maxResponseBytes) {
          finished = true;
          clearTimer();
          try {
            upstreamRes.destroy?.();
          } catch {
            // ignore destroy errors
          }
          if (upstreamReq && !upstreamReq.destroyed) {
            try {
              upstreamReq.destroy();
            } catch {
              // ignore destroy errors
            }
          }
          if (!res.destroyed) res.destroy();
          resolve();
          return;
        }
        if (!res.write(buffer)) {
          upstreamRes.pause?.();
          res.once("drain", () => {
            if (!finished) upstreamRes.resume?.();
          });
        }
      });

      upstreamRes.on("end", () => {
        if (finished) return;
        finished = true;
        clearTimer();
        if (!res.writableEnded) res.end();
        resolve();
      });

      upstreamRes.on("error", () => {
        if (finished) return;
        finished = true;
        clearTimer();
        if (!res.headersSent && !res.writableEnded) {
          sendError(
            req,
            res,
            502,
            "upstream_error",
            "Upstream request failed",
            {
              origin: allowedOrigin,
            },
          );
        } else if (!res.destroyed) {
          res.destroy();
        }
        resolve();
      });
    };

    try {
      if (config.requestImpl) {
        upstreamReq = config.requestImpl(requestOptions, onResponse);
      } else if (isHttps) {
        upstreamReq = https.request(requestOptions, onResponse);
      } else {
        upstreamReq = http.request(requestOptions, onResponse);
      }
    } catch {
      fail(502, "upstream_error", "Upstream request failed");
      return;
    }

    upstreamReq.on("error", () => {
      if (finished) return;
      fail(502, "upstream_error", "Upstream request failed");
    });

    res.on("close", () => {
      if (finished || res.writableFinished) return;
      finished = true;
      clearTimer();
      try {
        controller.abort();
      } catch {
        // ignore abort errors
      }
      if (upstreamReq && !upstreamReq.destroyed) {
        try {
          upstreamReq.destroy();
        } catch {
          // ignore destroy errors
        }
      }
      resolve();
    });

    try {
      upstreamReq.end(body ?? undefined);
    } catch {
      fail(502, "upstream_error", "Upstream request failed");
    }
  });
}

async function handleRequest(req, res, config) {
  const originHeader = req.headers.origin;
  const requestOrigin = Array.isArray(originHeader)
    ? originHeader[0]
    : originHeader;
  let allowedOrigin = null;

  if (requestOrigin !== undefined) {
    if (
      typeof requestOrigin !== "string" ||
      !config.allowedOrigins.includes(requestOrigin)
    ) {
      sendError(req, res, 403, "origin_not_allowed", "Origin is not allowed");
      return;
    }
    allowedOrigin = requestOrigin;
  }

  const method = (req.method ?? "").toUpperCase();

  if (method === "OPTIONS") {
    const requestedMethodHeader = req.headers["access-control-request-method"];
    const requestedMethod = Array.isArray(requestedMethodHeader)
      ? requestedMethodHeader[0]
      : requestedMethodHeader;
    if (
      typeof requestedMethod === "string" &&
      requestedMethod.length > 0 &&
      !ALLOWED_METHODS.has(requestedMethod.toUpperCase())
    ) {
      sendError(req, res, 403, "method_not_allowed", "Method is not allowed", {
        origin: allowedOrigin,
        headers: { allow: "GET, POST, OPTIONS" },
      });
      return;
    }

    const requestedHeadersHeader =
      req.headers["access-control-request-headers"];
    const requestedHeaders = Array.isArray(requestedHeadersHeader)
      ? requestedHeadersHeader.join(", ")
      : requestedHeadersHeader;
    const allowHeaders =
      typeof requestedHeaders === "string" && requestedHeaders.length <= 4096
        ? requestedHeaders.replace(/[\r\n]/g, "")
        : "Content-Type, X-MBX-APIKEY, X-Requested-With, Authorization";

    const headers = {
      ...createBaseResponseHeaders(allowedOrigin),
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": allowHeaders,
      "access-control-max-age": "600",
      "content-length": "0",
    };
    if (!req.readableEnded) req.resume();
    res.writeHead(204, headers);
    res.end();
    return;
  }

  if (!UPSTREAM_METHODS.has(method)) {
    sendError(req, res, 405, "method_not_allowed", "Method is not allowed", {
      origin: allowedOrigin,
      headers: { allow: "GET, POST, OPTIONS" },
    });
    return;
  }

  let target;
  let addresses;
  try {
    target = parseTargetUrl(req.url ?? "", { allowHttp: config.allowHttp });
    addresses = await resolveTargetAddresses(target, config.lookup);
  } catch (error) {
    if (error instanceof ProxyError) {
      sendError(req, res, error.statusCode, error.code, error.message, {
        origin: allowedOrigin,
      });
    } else {
      throw error;
    }
    return;
  }

  let body = null;
  if (method === "POST") {
    const lengthHeader = req.headers["content-length"];
    const declaredLength =
      typeof lengthHeader === "string" ? Number(lengthHeader) : NaN;
    if (
      Number.isFinite(declaredLength) &&
      declaredLength > config.maxRequestBodyBytes
    ) {
      sendError(
        req,
        res,
        413,
        "request_too_large",
        "Request body exceeds size limit",
        { origin: allowedOrigin, close: true },
      );
      return;
    }
    try {
      body = await readRequestBody(req, config.maxRequestBodyBytes);
    } catch (error) {
      if (error instanceof ProxyError) {
        sendError(req, res, error.statusCode, error.code, error.message, {
          origin: allowedOrigin,
          close: error.statusCode === 413,
        });
      } else {
        throw error;
      }
      return;
    }
  } else if (!req.readableEnded) {
    req.resume();
  }

  await proxyTarget(req, res, target, addresses, body, allowedOrigin, config);
}

export function createProxyServer(options = {}) {
  const allowedOrigins =
    options.allowedOrigins !== undefined
      ? parseAllowedOrigins(options.allowedOrigins)
      : parseAllowedOrigins(process.env.ALLOWED_ORIGINS);

  const config = {
    allowedOrigins,
    allowHttp:
      options.allowHttp !== undefined
        ? options.allowHttp === true
        : parseBool(process.env.ALLOW_HTTP),
    maxRequestBodyBytes:
      options.maxRequestBodyBytes ??
      parsePositiveInt(
        process.env.MAX_REQUEST_BODY_BYTES,
        DEFAULT_MAX_REQUEST_BODY_BYTES,
      ),
    maxResponseBytes:
      options.maxResponseBytes ??
      parsePositiveInt(
        process.env.MAX_RESPONSE_BYTES,
        DEFAULT_MAX_RESPONSE_BYTES,
      ),
    timeoutMs:
      options.timeoutMs ??
      parsePositiveInt(process.env.PROXY_TIMEOUT_MS, DEFAULT_TIMEOUT_MS),
    lookup: options.lookup ?? dnsLookup,
    requestImpl: options.requestImpl,
  };

  const server = http.createServer((req, res) => {
    handleRequest(req, res, config).catch(() => {
      if (!res.headersSent && !res.writableEnded) {
        sendError(req, res, 500, "internal_error", "Internal proxy error");
      } else if (!res.destroyed) {
        res.destroy();
      }
    });
  });

  server.requestTimeout = Math.max(config.timeoutMs + 1000, 2000);
  server.headersTimeout = Math.min(10_000, server.requestTimeout);
  server.keepAliveTimeout = 5000;
  return server;
}

function startServerFromEnv() {
  const host = process.env.HOST?.trim() || DEFAULT_HOST;
  const port = parsePort(process.env.PORT);
  const server = createProxyServer();

  server.on("error", () => {
    console.error("CORS proxy failed to start");
    process.exitCode = 1;
  });

  server.listen(port, host, () => {
    const address = server.address();
    const boundPort =
      address && typeof address === "object" ? address.port : port;
    console.log(`CORS proxy listening on ${host}:${boundPort}`);
  });

  return server;
}

const entryPath = process.argv[1];
if (
  entryPath &&
  import.meta.url === pathToFileURL(resolvePath(entryPath)).href
) {
  startServerFromEnv();
}
