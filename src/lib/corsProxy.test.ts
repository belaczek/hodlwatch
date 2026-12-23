// @vitest-environment node
import { afterEach, describe, expect, it } from "vite-plus/test";
import { EventEmitter } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";
// @ts-expect-error -- plain ESM script without type declarations
import * as corsProxy from "../../scripts/cors-server.mjs";

type ParseTarget = (input: string, options?: { allowHttp?: boolean }) => URL;

type FakeRequestOptions = {
  hostname: string;
  port: number;
  path: string;
  method: string;
  headers: Record<string, string | string[]>;
  lookup: (
    hostname: string,
    options: Record<string, unknown> | ((...args: unknown[]) => void),
    callback?: (...args: unknown[]) => void,
  ) => void;
  servername?: string;
  signal?: AbortSignal;
};

type FakeClientRequest = EventEmitter & {
  destroyed: boolean;
  ended: boolean;
  end(body?: Buffer | string): void;
  destroy(): void;
};

type FakeIncomingMessage = Readable & {
  statusCode: number;
  headers: Record<string, string>;
};

type ProxyOptions = {
  allowedOrigins?: string[];
  allowHttp?: boolean;
  maxRequestBodyBytes?: number;
  maxResponseBytes?: number;
  timeoutMs?: number;
  lookup?: (
    hostname: string,
    options: { all: boolean; verbatim: boolean },
  ) => Promise<Array<{ address: string; family: number }>>;
  requestImpl?: (
    options: FakeRequestOptions,
    callback: (response: FakeIncomingMessage) => void,
  ) => FakeClientRequest;
};

const parseTargetUrl = corsProxy.parseTargetUrl as ParseTarget;
const isBlockedIp = corsProxy.isBlockedIp as (ip: string) => boolean;
const isBlockedHostname = corsProxy.isBlockedHostname as (hostname: string) => boolean;
const filterRequestHeaders = corsProxy.filterRequestHeaders as (
  headers: Record<string, string | string[] | undefined>,
) => Record<string, string | string[]>;
const filterResponseHeaders = corsProxy.filterResponseHeaders as (
  headers: Record<string, string | string[] | undefined>,
) => Record<string, string | string[]>;
const parseAllowedOrigins = corsProxy.parseAllowedOrigins as (value: unknown) => string[];
const parsePort = corsProxy.parsePort as (value: unknown) => number;
const createProxyServer = corsProxy.createProxyServer as (options?: ProxyOptions) => http.Server;
const ProxyError = corsProxy.ProxyError as new (
  statusCode: number,
  code: string,
  message: string,
) => Error & { statusCode: number; code: string };

function expectProxyError(fn: () => unknown, code: string, statusCode: number) {
  let thrown: unknown;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(ProxyError);
  expect((thrown as InstanceType<typeof ProxyError>).code).toBe(code);
  expect((thrown as InstanceType<typeof ProxyError>).statusCode).toBe(statusCode);
}

type FakeResponse = {
  statusCode?: number;
  headers?: Record<string, string>;
  chunks?: string[];
  neverRespond?: boolean;
};

function createFakeTransport(response: FakeResponse) {
  const requests: FakeRequestOptions[] = [];
  const bodies: Array<string | undefined> = [];

  const requestImpl = (
    options: FakeRequestOptions,
    callback: (res: FakeIncomingMessage) => void,
  ): FakeClientRequest => {
    requests.push(options);
    const req = new EventEmitter() as FakeClientRequest;
    req.destroyed = false;
    req.ended = false;
    req.destroy = () => {
      req.destroyed = true;
    };
    req.end = (body?: Buffer | string) => {
      req.ended = true;
      bodies.push(
        body === undefined ? undefined : Buffer.isBuffer(body) ? body.toString("utf8") : body,
      );
      if (response.neverRespond) return;
      queueMicrotask(() => {
        const upstreamRes = new Readable({ read() {} }) as FakeIncomingMessage;
        upstreamRes.statusCode = response.statusCode ?? 200;
        upstreamRes.headers = response.headers ?? {};
        (upstreamRes as unknown as { destroyed: boolean }).destroyed = false;
        (upstreamRes as unknown as { destroy: () => void }).destroy = () => {
          (upstreamRes as unknown as { destroyed: boolean }).destroyed = true;
        };
        callback(upstreamRes);
        if (upstreamRes.destroyed) return;
        for (const chunk of response.chunks ?? []) {
          if (!upstreamRes.destroyed) upstreamRes.push(chunk);
        }
        if (!upstreamRes.destroyed) upstreamRes.push(null);
      });
    };
    return req;
  };

  return { requestImpl, requests, bodies };
}

const servers: http.Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.closeAllConnections?.();
          server.close(() => resolve());
        }),
    ),
  );
});

async function startProxy(options?: ProxyOptions) {
  const server = createProxyServer(options);
  servers.push(server);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address() as AddressInfo;
  return { server, port: address.port };
}

type ProxyResponse = {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
};

function requestProxy(
  port: number,
  options: {
    method?: string;
    path: string;
    headers?: Record<string, string>;
    body?: string;
  },
): Promise<ProxyResponse> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        method: options.method ?? "GET",
        path: options.path,
        headers: { connection: "close", ...options.headers },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    if (options.body !== undefined) req.write(options.body);
    req.end();
  });
}

describe("parseTargetUrl", () => {
  it("parses a raw absolute target URL after the leading slash", () => {
    const target = parseTargetUrl("/https://api.example.com/path?x=1&y=two%20words");
    expect(target.protocol).toBe("https:");
    expect(target.hostname).toBe("api.example.com");
    expect(target.pathname).toBe("/path");
    expect(target.search).toBe("?x=1&y=two%20words");
    expect(target.href).toBe("https://api.example.com/path?x=1&y=two%20words");
  });

  it("parses a URI-encoded absolute target URL", () => {
    const target = parseTargetUrl("/https%3A%2F%2Fapi.example.com%2Fpath%3Fx%3D1%26y%3Dtwo");
    expect(target.href).toBe("https://api.example.com/path?x=1&y=two");
  });

  it("strips fragments from targets", () => {
    const target = parseTargetUrl("/https://api.example.com/path#fragment");
    expect(target.hash).toBe("");
    expect(target.href).toBe("https://api.example.com/path");
  });

  it("rejects http targets by default", () => {
    expectProxyError(
      () => parseTargetUrl("/http://api.example.com/path"),
      "scheme_not_allowed",
      403,
    );
    expectProxyError(
      () => parseTargetUrl("/http%3A%2F%2Fapi.example.com%2Fpath"),
      "scheme_not_allowed",
      403,
    );
  });

  it("allows http only when explicitly enabled", () => {
    const target = parseTargetUrl("/http://127.0.0.1:8081/path", {
      allowHttp: true,
    });
    expect(target.protocol).toBe("http:");
    expect(target.hostname).toBe("127.0.0.1");
    expect(target.port).toBe("8081");
  });

  it("rejects non-http schemes", () => {
    for (const value of [
      "/ftp://example.com/file",
      "/file:///etc/passwd",
      "/javascript:alert(1)",
      "/data:text/plain,hi",
    ]) {
      expectProxyError(() => parseTargetUrl(value), "scheme_not_allowed", 403);
    }
  });

  it("rejects URLs containing credentials", () => {
    for (const value of [
      "/https://user:pass@api.example.com/",
      "/https://user@api.example.com/",
      "/https://:pass@api.example.com/",
      "/https://@api.example.com/",
      "/https%3A%2F%2Fuser%3Apass%40api.example.com%2F",
    ]) {
      expectProxyError(() => parseTargetUrl(value), "credentials_not_allowed", 400);
    }
  });

  it("rejects malformed and relative targets", () => {
    for (const value of [
      "",
      "/",
      "//https://api.example.com/",
      "https://api.example.com/",
      "/api/v1/time",
      "/%2F%2Fapi.example.com",
      "/https://",
      "/https://api.example.com:99999/",
      "/https://api.example.com:0/",
      "/https%3A%2F%2Fapi.example.com%2F%E0%A4%A",
      "/https://api.example.com/has space",
    ]) {
      expectProxyError(() => parseTargetUrl(value), "invalid_target", 400);
    }
  });
});

describe("isBlockedIp", () => {
  it("blocks private, loopback, link-local, metadata, and reserved IPv4", () => {
    for (const address of [
      "0.0.0.0",
      "10.0.0.1",
      "10.255.255.255",
      "100.64.0.1",
      "100.100.100.200",
      "127.0.0.1",
      "127.1.2.3",
      "169.254.169.254",
      "169.254.0.1",
      "172.16.0.1",
      "172.31.255.255",
      "192.0.0.192",
      "192.0.2.1",
      "192.168.1.1",
      "198.18.0.1",
      "198.51.100.1",
      "203.0.113.1",
      "224.0.0.1",
      "255.255.255.255",
    ]) {
      expect(isBlockedIp(address), address).toBe(true);
    }
  });

  it("allows public IPv4 addresses", () => {
    for (const address of [
      "1.1.1.1",
      "8.8.8.8",
      "93.184.216.34",
      "104.16.0.1",
      "100.128.0.1",
      "172.32.0.1",
      "169.253.255.255",
    ]) {
      expect(isBlockedIp(address), address).toBe(false);
    }
  });

  it("blocks loopback, private, link-local, and reserved IPv6", () => {
    for (const address of [
      "::",
      "::1",
      "fc00::1",
      "fd12:3456:789a::1",
      "fe80::1",
      "fe80::1%eth0",
      "fec0::1",
      "ff02::1",
      "2001:db8::1",
      "2001:2::1",
      "100::1",
      "64:ff9b::7f00:1",
      "2002:7f00:1::",
      "2001:0:4136:e378:8000:63bf:3fff:fdd2",
      "::ffff:127.0.0.1",
      "::ffff:10.0.0.1",
      "::ffff:7f00:1",
      "::ffff:169.254.169.254",
      "::ffff:192.168.1.1",
      "::ffff:0:127.0.0.1",
      "::ffff:0:169.254.169.254",
      "::ffff:0:10.0.0.1",
      "::127.0.0.1",
    ]) {
      expect(isBlockedIp(address), address).toBe(true);
    }
  });

  it("allows public IPv6 addresses", () => {
    for (const address of ["2606:4700:4700::1111", "2001:4860:4860::8888", "::ffff:8.8.8.8"]) {
      expect(isBlockedIp(address), address).toBe(false);
    }
  });

  it("treats invalid IP strings as blocked", () => {
    for (const address of ["", "not-an-ip", "999.1.1.1", "127.0.0.1:443"]) {
      expect(isBlockedIp(address), address).toBe(true);
    }
  });

  it("blocks localhost and internal hostnames", () => {
    for (const hostname of [
      "localhost",
      "LOCALHOST.",
      "api.localhost",
      "metadata.google.internal",
      "printer.local",
      "service.internal",
      "",
    ]) {
      expect(isBlockedHostname(hostname), hostname).toBe(true);
    }
    expect(isBlockedHostname("api.binance.com")).toBe(false);
  });
});

describe("header filtering", () => {
  it("strips sensitive and hop-by-hop request headers but keeps exchange auth", () => {
    const filtered = filterRequestHeaders({
      host: "proxy.local",
      origin: "http://localhost:3000",
      referer: "http://localhost:3000/app",
      cookie: "session=secret",
      "content-length": "123",
      "accept-encoding": "gzip, br",
      connection: "keep-alive, x-hop",
      "x-hop": "drop-me",
      "keep-alive": "timeout=5",
      "proxy-authorization": "Basic abc",
      "x-forwarded-for": "1.2.3.4",
      "x-mbx-apikey": "api-key",
      authorization: "Bearer exchange-token",
      "x-custom-exchange-header": "custom",
      "content-type": "application/json",
    });
    expect(filtered).toEqual({
      "x-mbx-apikey": "api-key",
      authorization: "Bearer exchange-token",
      "x-custom-exchange-header": "custom",
      "content-type": "application/json",
    });
  });

  it("strips hop-by-hop and set-cookie response headers", () => {
    const filtered = filterResponseHeaders({
      "content-type": "application/json",
      "set-cookie": "session=secret; HttpOnly",
      connection: "close, x-drop",
      "x-drop": "drop-me",
      "transfer-encoding": "chunked",
      "keep-alive": "timeout=5",
      "access-control-allow-origin": "*",
      "x-ratelimit-used": "3",
    });
    expect(filtered).toEqual({
      "content-type": "application/json",
      "x-ratelimit-used": "3",
    });
  });
});

describe("parseAllowedOrigins", () => {
  it("defaults to local dev origins and hodl.watch", () => {
    expect(parseAllowedOrigins(undefined)).toEqual([
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "https://hodl.watch",
    ]);
  });

  it("parses comma-separated origins and normalizes them", () => {
    expect(parseAllowedOrigins("https://hodl.watch/, http://localhost:3000, not a url")).toEqual([
      "https://hodl.watch",
      "http://localhost:3000",
    ]);
  });
});

describe("parsePort", () => {
  it("defaults to 8080 when the port is unset or empty", () => {
    expect(parsePort(undefined)).toBe(8080);
    expect(parsePort(null)).toBe(8080);
    expect(parsePort("")).toBe(8080);
    expect(parsePort("   ")).toBe(8080);
  });

  it("accepts valid numeric ports and rejects invalid ones", () => {
    expect(parsePort("3000")).toBe(3000);
    expect(parsePort(8081)).toBe(8081);
    expect(parsePort("0")).toBe(0);
    expect(parsePort("99999")).toBe(8080);
    expect(parsePort("not-a-port")).toBe(8080);
  });
});

describe("cors proxy server", () => {
  it("handles allowed preflight requests with CORS and security headers", async () => {
    const { port } = await startProxy();
    const response = await requestProxy(port, {
      method: "OPTIONS",
      path: "/https://api.example.com/v1/order",
      headers: {
        origin: "http://localhost:3000",
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type, x-mbx-apikey",
      },
    });
    expect(response.status).toBe(204);
    expect(response.body).toBe("");
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(response.headers["access-control-allow-methods"]).toBe("GET, POST, OPTIONS");
    expect(response.headers["access-control-allow-headers"]).toBe("content-type, x-mbx-apikey");
    expect(response.headers["access-control-max-age"]).toBe("600");
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["referrer-policy"]).toBe("no-referrer");
  });

  it("rejects requests from origins that are not allowed", async () => {
    const { port } = await startProxy({
      lookup: async () => {
        throw new Error("lookup must not be called");
      },
    });
    const response = await requestProxy(port, {
      path: "/https://api.example.com/v1/time",
      headers: { origin: "https://evil.example" },
    });
    expect(response.status).toBe(403);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
    expect(JSON.parse(response.body).error.code).toBe("origin_not_allowed");
  });

  it("rejects requests without an Origin header", async () => {
    const { port } = await startProxy({
      lookup: async () => {
        throw new Error("lookup must not be called");
      },
    });
    const response = await requestProxy(port, {
      path: "/https://api.example.com/v1/time",
    });
    expect(response.status).toBe(403);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
    expect(JSON.parse(response.body).error.code).toBe("origin_not_allowed");
  });

  it("rejects unsupported methods", async () => {
    const { port } = await startProxy();
    const response = await requestProxy(port, {
      method: "DELETE",
      path: "/https://api.example.com/v1/order",
      headers: { origin: "http://localhost:3000" },
    });
    expect(response.status).toBe(405);
    expect(response.headers.allow).toBe("GET, POST, OPTIONS");
    expect(JSON.parse(response.body).error.code).toBe("method_not_allowed");
  });

  it("rejects http targets unless explicitly enabled", async () => {
    const { port } = await startProxy({
      lookup: async () => {
        throw new Error("lookup must not be called");
      },
    });
    const response = await requestProxy(port, {
      path: "/http://api.example.com/v1/time",
      headers: { origin: "http://localhost:3000" },
    });
    expect(response.status).toBe(403);
    expect(JSON.parse(response.body).error.code).toBe("scheme_not_allowed");
  });

  it("blocks localhost, loopback, metadata, and private targets", async () => {
    const { port } = await startProxy({
      lookup: async () => {
        throw new Error("lookup must not be called");
      },
    });
    for (const path of [
      "/https://localhost/latest/meta-data",
      "/https://127.0.0.1/",
      "/https://169.254.169.254/latest/meta-data",
      "/https://[::1]/",
      "/https://[::ffff:0:127.0.0.1]/",
      "/https://[::ffff:0:169.254.169.254]/",
      "/https://metadata.google.internal/computeMetadata/v1/",
      "/https://api.localhost/",
    ]) {
      const response = await requestProxy(port, {
        path,
        headers: { origin: "http://localhost:3000" },
      });
      expect(response.status, path).toBe(403);
      expect(JSON.parse(response.body).error.code, path).toBe("blocked_target");
      expect(response.headers["cache-control"]).toBe("no-store");
    }
  });

  it("blocks targets when any resolved DNS address is private", async () => {
    const transport = createFakeTransport({ chunks: ["should not run"] });
    const { port } = await startProxy({
      lookup: async () => [
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.5", family: 4 },
      ],
      requestImpl: transport.requestImpl,
    });
    const response = await requestProxy(port, {
      path: "/https://mixed.example.com/",
      headers: { origin: "http://localhost:3000" },
    });
    expect(response.status).toBe(403);
    expect(JSON.parse(response.body).error.code).toBe("blocked_target");
    expect(transport.requests).toHaveLength(0);
  });

  it("forwards GET/POST requests and strips sensitive headers", async () => {
    const transport = createFakeTransport({
      statusCode: 200,
      headers: {
        "content-type": "application/json",
        "content-length": "11",
        "set-cookie": "session=secret; HttpOnly",
        connection: "close",
        "x-upstream": "yes",
      },
      chunks: ['{"ok":true}'],
    });
    const lookupCalls: Array<{ hostname: string; options: unknown }> = [];
    const { port } = await startProxy({
      lookup: async (hostname, options) => {
        lookupCalls.push({ hostname, options });
        return [{ address: "93.184.216.34", family: 4 }];
      },
      requestImpl: transport.requestImpl,
    });

    const response = await requestProxy(port, {
      method: "POST",
      path: "/https%3A%2F%2Fapi.example.com%2Fv1%2Forder%3Fpair%3DBTC-USD",
      headers: {
        origin: "https://hodl.watch",
        host: "proxy.local",
        cookie: "a=b",
        referer: "https://evil.example/",
        connection: "close, x-remove",
        "x-remove": "1",
        "x-mbx-apikey": "api-key",
        authorization: "Bearer exchange-token",
        "content-type": "application/json",
        "accept-encoding": "gzip, br",
        "x-custom": "yes",
      },
      body: '{"qty":1}',
    });

    expect(response.status).toBe(200);
    expect(response.body).toBe('{"ok":true}');
    expect(response.headers["content-type"]).toBe("application/json");
    expect(response.headers["x-upstream"]).toBe("yes");
    expect(response.headers["access-control-allow-origin"]).toBe("https://hodl.watch");
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(response.headers["proxy-connection"]).toBeUndefined();

    expect(lookupCalls).toEqual([
      { hostname: "api.example.com", options: { all: true, verbatim: true } },
    ]);
    expect(transport.requests).toHaveLength(1);
    const sent = transport.requests[0];
    expect(sent.hostname).toBe("api.example.com");
    expect(sent.port).toBe(443);
    expect(sent.path).toBe("/v1/order?pair=BTC-USD");
    expect(sent.method).toBe("POST");
    expect(sent.headers.host).toBe("api.example.com");
    expect(sent.headers.origin).toBeUndefined();
    expect(sent.headers.cookie).toBeUndefined();
    expect(sent.headers.referer).toBeUndefined();
    expect(sent.headers["x-remove"]).toBeUndefined();
    expect(sent.headers["accept-encoding"]).toBeUndefined();
    expect(sent.headers["content-length"]).toBe("9");
    expect(sent.headers["x-mbx-apikey"]).toBe("api-key");
    expect(sent.headers.authorization).toBe("Bearer exchange-token");
    expect(sent.headers["x-custom"]).toBe("yes");
    expect(sent.headers["content-type"]).toBe("application/json");
    expect(transport.bodies).toEqual(['{"qty":1}']);

    const allResults: unknown[] = [];
    sent.lookup("api.example.com", { all: true }, (...args: unknown[]) => {
      allResults.push(args);
    });
    expect(allResults).toEqual([[null, [{ address: "93.184.216.34", family: 4 }]]]);

    const singleResults: unknown[] = [];
    sent.lookup("api.example.com", {}, (...args: unknown[]) => {
      singleResults.push(args);
    });
    expect(singleResults).toEqual([[null, "93.184.216.34", 4]]);
  });

  it("rejects request bodies over the configured limit", async () => {
    const transport = createFakeTransport({ chunks: ["ok"] });
    const { port } = await startProxy({
      maxRequestBodyBytes: 8,
      lookup: async () => [{ address: "93.184.216.34", family: 4 }],
      requestImpl: transport.requestImpl,
    });
    const response = await requestProxy(port, {
      method: "POST",
      path: "/https://api.example.com/v1/order",
      headers: { origin: "http://localhost:3000" },
      body: "this body is too large",
    });
    expect(response.status).toBe(413);
    expect(JSON.parse(response.body).error.code).toBe("request_too_large");
    expect(transport.requests).toHaveLength(0);
  });

  it("blocks upstream redirects", async () => {
    const transport = createFakeTransport({
      statusCode: 302,
      headers: { location: "https://redirected.example/" },
    });
    const { port } = await startProxy({
      lookup: async () => [{ address: "93.184.216.34", family: 4 }],
      requestImpl: transport.requestImpl,
    });
    const response = await requestProxy(port, {
      path: "/https://api.example.com/redirect",
      headers: { origin: "http://localhost:3000" },
    });
    expect(response.status).toBe(502);
    expect(JSON.parse(response.body).error.code).toBe("redirect_blocked");
  });

  it("rejects upstream responses over the configured limit", async () => {
    const transport = createFakeTransport({
      statusCode: 200,
      headers: { "content-length": "1000" },
      chunks: ["x".repeat(1000)],
    });
    const { port } = await startProxy({
      maxResponseBytes: 10,
      lookup: async () => [{ address: "93.184.216.34", family: 4 }],
      requestImpl: transport.requestImpl,
    });
    const response = await requestProxy(port, {
      path: "/https://api.example.com/large",
      headers: { origin: "http://localhost:3000" },
    });
    expect(response.status).toBe(502);
    expect(JSON.parse(response.body).error.code).toBe("response_too_large");
  });

  it("times out unresponsive upstream requests", async () => {
    const transport = createFakeTransport({ neverRespond: true });
    const { port } = await startProxy({
      timeoutMs: 50,
      lookup: async () => [{ address: "93.184.216.34", family: 4 }],
      requestImpl: transport.requestImpl,
    });
    const response = await requestProxy(port, {
      path: "/https://api.example.com/v1/time",
      headers: { origin: "http://localhost:3000" },
    });
    expect(response.status).toBe(504);
    expect(JSON.parse(response.body).error.code).toBe("upstream_timeout");
  });
});
