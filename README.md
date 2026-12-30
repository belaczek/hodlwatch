# hodl.watch

Simple, yet powerful web app for automatic crypto portfolio tracking, with fancy chart.

The app stores all of your data in browser `localStorage`. Exchange API keys only leave your browser when talking directly to the selected exchange (or an optional proxy you configure). If you turn on the optional [crowd mood](#crowd-mood-optional), your AssetFeed key and the symbols of your largest holdings are sent to AssetFeed.

## Features

- Stacked portfolio value chart with multiple timeframes (1D, 1W, 1M, 6M, 1Y, 2Y)
- Automatic balance import from 100+ exchanges via [ccxt](https://github.com/ccxt/ccxt)
- Current and historical prices from [CryptoCompare](https://min-api.cryptocompare.com/)
- Filter by exchange or coin, intuitive stacked chart, portfolio stats
- Multiple quote currencies (USD, EUR, GBP, CHF, CZK)
- Encrypted import/export of exchange credentials
- Offline demo mode with sample exchanges, holdings and simulated prices
- Private, client-side storage with no backend

## Crowd mood (optional)

Paste an [AssetFeed](https://assetfeed.com/market-data/api?utm_source=github&utm_medium=pr&utm_campaign=integrations&utm_content=hodlwatch) API key in settings to see, next to each coin, how all public posts about it lean (Very bearish to Very bullish) and the date of that reading. It is a reading of posts, not a price and not a trading signal.

- Off until a key is saved, and never requested in demo mode.
- The symbols of up to 20 of your largest holdings are sent to AssetFeed; amounts, balances and exchange keys are not.
- The key is stored in `localStorage` and is not included in exports. RESET removes it.

## Modernized stack (2026)

- Node.js 26 (see `.nvmrc`)
- pnpm 12
- [Vite+](https://viteplus.dev/) via the `vp` CLI for dev, build, preview, checks, tests, formatting and staged-file hooks
- React 19
- TypeScript 7 via Vite+'s bundled `tsrs` compiler in strict mode
- [TanStack Router](https://tanstack.com/router) for SPA routing
- Redux Toolkit 2 + React-Redux 9
- Tailwind CSS 4 with the Vite plugin
- Recharts 3
- ccxt 4, native `fetch`, big.js 7, date-fns 4, sonner
- Vitest (bundled with Vite+), Testing Library, Playwright
- Oxlint and Oxfmt (via `vp check`) replacing ESLint and Prettier

## Requirements

- [Node.js 26](https://nodejs.org/) (latest LTS)
- [pnpm 12](https://pnpm.io/)

Node 26 is the latest LTS at the time of this modernization. The repo includes `.nvmrc` and `.node-version` so version managers pick the right runtime. `vite-plus` is installed as a project-local dependency, so every `vp` command runs through `pnpm exec vp` or the package scripts.

## How to run locally

```sh
# 1. install dependencies
pnpm install

# 2. start the Vite dev server
pnpm dev                # or: pnpm exec vp dev

# 3. run format, lint and TypeScript checks
pnpm check              # or: pnpm exec vp check

# 4. run unit tests
pnpm test               # or: pnpm exec vp test

# 5. build the static SPA (outputs to dist/)
pnpm build              # or: pnpm exec vp build

# 6. preview the production build
pnpm start              # or: pnpm exec vp preview

# 7. (optional) run the hardened local CORS proxy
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
pnpm check         # Oxfmt + Oxlint + type checks via vp
pnpm audit --audit-level=low # fail on known CVEs in dependencies
pnpm test          # Vitest via vp
pnpm test:coverage # coverage report
pnpm test:e2e      # Playwright end-to-end tests against the production build
pnpm typecheck     # Vite+ tsrs type check (vp check --no-fmt --no-lint)
```

The E2E suite mocks exchange and price API responses so it runs offline and never uses real credentials.

## Security notes

- Exchange API keys and secrets stay in browser memory and `localStorage`; they are never sent to any first-party server. Turning on the optional crowd mood sends your AssetFeed key and the symbols of your largest holdings to AssetFeed.
- Import/export uses Web Crypto: PBKDF2-SHA256 + AES-256-GCM with a versioned format and optional user passphrase. Legacy CryptoJS export strings are still decryptable for backwards compatibility.
- Imported data is schema-validated and sanitized against prototype pollution, including rejecting insecure proxy URLs.
- Export accepts an optional passphrase for stronger protection; set one whenever you share or back up an export string.
- Credentials and balances are never logged to the console.
- CI runs `pnpm audit --audit-level=low` on every pull request and push, covering production and development dependencies. The verify job must pass before the GitHub Pages deploy job can run, so known vulnerabilities block both merging and deployment when the verify check is required in branch protection.
- The local CORS proxy blocks SSRF targets and refuses plain HTTP targets.
- A Content-Security-Policy meta tag is first in `index.html`, alongside a `no-referrer` policy and `noopener noreferrer` on external links. GitHub Pages cannot send custom HTTP headers, so `frame-ancestors` / `X-Frame-Options` must be added at a host that supports them.
- Because `localStorage` is readable by scripts on the same origin, avoid installing untrusted browser extensions and keep the app updated. Encrypt exports with care.

## Architecture

```
index.html      Vite HTML entry (CSP, metadata, icons)
src/
  main.tsx      React entry point
  router.tsx    TanStack Router route tree
  pages/        Route components (intro and main screen)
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

## Tooling notes

- `vite.config.ts` holds the single Vite+ configuration for Vite plugins, Vitest, Oxlint, Oxfmt, tsrs type checks and staged-file checks. Vite+ bundles `tsrs` (the Rust port of the TypeScript 7 compiler), so there is no separate `typescript` package to maintain.
- `pnpm check` runs Oxfmt formatting checks, Oxlint linting (with type-aware rules) and type checks. Use `pnpm exec vp check --fix` to format and apply safe lint fixes.
- `pnpm exec vp staged` runs the staged-file check configured in `vite.config.ts`; `.vite-hooks/pre-commit` invokes it after `vp config`.
- The `spaRoutesPlugin` in `vite.config.ts` emits the built SPA shell to `dist/app/index.html` and `dist/404.html` for GitHub Pages deep links and verifies `.nojekyll` and `CNAME` are present, so `vp build` alone produces deployable output.

## Deployment

The GitHub Actions workflow in `.github/workflows/build.yml` runs `pnpm check`, TypeScript type checking, unit tests, build and Playwright end-to-end tests on pushes and pull requests. Pushes to `master` deploy the static `dist/` directory to the `gh-pages` branch. The export assumes root deployment on the custom domain from `public/CNAME` (`hodl.watch`); forks using GitHub project pages need to adjust `base` in `vite.config.ts` and the CNAME.

Built with React, Vite+, TanStack Router, Redux Toolkit, ccxt, Recharts and CryptoCompare.

### Keep calm and hodl!
