# hodl.watch

Simple, yet powerful web app for automatic crypto portfolio tracking, with fancy chart.

The app stores all of your data in browser `localStorage`. API keys only leave your browser when talking directly to the selected exchange (or an optional proxy you configure).

## Features

- Stacked portfolio value chart with multiple timeframes (1D, 1W, 1M, 6M, 1Y, 2Y)
- Automatic balance import from 100+ exchanges via [ccxt](https://github.com/ccxt/ccxt)
- Current and historical prices from [CryptoCompare](https://min-api.cryptocompare.com/)
- Filter by exchange or coin, performant stacked chart, portfolio stats
- Multiple quote currencies (USD, EUR, GBP, CHF, CZK)
- Encrypted import/export of exchange credentials
- Private, client-side storage with no backend

## Modernized stack (2026)

- Node.js 26 (see `.nvmrc`)
- pnpm 12
- Next.js 16 App Router with static export
- React 19
- TypeScript 6 in strict mode
- Redux Toolkit 2 + React-Redux 9
- Tailwind CSS 4
- Recharts 3
- ccxt 4, native `fetch`, big.js 7, date-fns 4, sonner
- Vitest 5 + Testing Library, Playwright
- ESLint 10 flat config + Prettier 3

## Requirements

- [Node.js 26](https://nodejs.org/) (latest LTS)
- [pnpm 12](https://pnpm.io/)

Node 26 is the latest LTS at the time of this modernization. The repo includes `.nvmrc` and `.node-version` so version managers pick the right runtime.

## How to run locally

```sh
# 1. install dependencies
pnpm install

# 2. start the dev server
pnpm dev

# 3. build the static site (outputs to out/)
pnpm build

# 4. preview the exported site
pnpm start

# 5. (optional) run the hardened local CORS proxy
pnpm cors-server
```

Open http://localhost:3000 after `pnpm dev` or `pnpm start`.

### Local CORS proxy

Some exchanges do not allow browser requests directly. This repo includes a small local CORS proxy in `scripts/cors-server.mjs` (replaces the abandoned `cors-anywhere` package).

```sh
pnpm cors-server
# in the app, enable proxy for an exchange and use http://localhost:8080/
```

Security defaults:

- binds to `127.0.0.1:8080` by default (override with `HOST` / `PORT`)
- accepts `https://` targets by default (`ALLOW_HTTP=true` is an explicit, unsafe opt-in for local testing)
- blocks localhost, private, link-local and cloud metadata IP ranges
- validates every resolved IP and blocks redirects
- allows only configured origins (`http://localhost:3000`, `http://127.0.0.1:3000`, `https://hodl.watch` by default, override with `ALLOWED_ORIGINS`)
- limits request/response sizes and timeouts (`MAX_REQUEST_BODY_BYTES`, `MAX_RESPONSE_BYTES`, `PROXY_TIMEOUT_MS`)
- never logs request headers or bodies

**Warning:** any third-party CORS proxy you use can see your API requests. Prefer running the local proxy yourself.

## Testing and verification

```sh
pnpm test          # Vitest unit/component tests
pnpm test:coverage # coverage report
pnpm test:e2e      # Playwright end-to-end tests against the static export
pnpm typecheck     # TypeScript strict check
pnpm lint          # ESLint
pnpm format:check  # Prettier check
```

The E2E suite mocks exchange and price API responses so it runs offline and never uses real credentials.

## Security notes

- API keys and secrets stay in browser memory and `localStorage`; they are never sent to any first-party server.
- Import/export uses Web Crypto: PBKDF2-SHA256 + AES-256-GCM with a versioned format and optional user passphrase. Legacy CryptoJS export strings are still decryptable for backwards compatibility.
- Imported data is schema-validated and sanitized against prototype pollution, including rejecting insecure proxy URLs.
- Export accepts an optional passphrase for stronger protection; set one whenever you share or back up an export string.
- Credentials and balances are never logged to the console.
- The local CORS proxy blocks SSRF targets and refuses plain HTTP targets.
- A Content-Security-Policy meta tag is placed ahead of the bootstrap scripts at build time, together with a `no-referrer` policy and external-link `noopener noreferrer` protections. GitHub Pages cannot send custom headers, so meta CSP limitations (for example `frame-ancestors` / `X-Frame-Options`) remain; add response headers at your host if it supports them.
- Because `localStorage` is readable by scripts on the same origin, avoid installing untrusted browser extensions and keep the app updated. Encrypt exports with care.

## Architecture

```
src/
  app/          Next.js App Router pages, layout, global styles
  components/   Presentational React components
  containers/   Connected components and modals
  hooks/        React hooks (lazy exchange service)
  lib/          Constants, types, pricing, exchange API, crypto, storage, math
  store/        Redux Toolkit slices, thunks, selectors, persistence
  tests/        Vitest setup
e2e/            Playwright browser tests
scripts/        Hardened local CORS proxy
```

All user data is stored under the `localStorage` key `state`. Existing data from older versions is migrated automatically.

## Deployment

The GitHub Actions workflow in `.github/workflows/build.yml` runs lint, typecheck, unit tests, build and Playwright end-to-end tests on pushes and pull requests. Pushes to `master` deploy the static `out/` directory to the `gh-pages` branch. The static export assumes the custom domain at the site root (`public/CNAME` contains `hodl.watch`); forks served from a project subpath need to adjust `basePath`/`assetPrefix` and the CNAME accordingly.

Built with React, Next.js, Redux Toolkit, ccxt, Recharts and CryptoCompare.

### Keep calm and hodl!
