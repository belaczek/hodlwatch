// ccxt only imports undici on its Node.js code path. The browser build uses
// the native fetch API, so this stub keeps Node-only undici code out of the
// client bundle.
export {};
