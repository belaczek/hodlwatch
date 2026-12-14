"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Provider } from "react-redux";
import { makeStore, type AppStore } from "@/store/configureStore";

interface ProvidersProps {
  children: ReactNode;
}

const subscribe = () => () => {};

/**
 * Client-side store provider.
 *
 * Children are rendered only after the client has mounted (using a server
 * snapshot of `false` and a client snapshot of `true`). This keeps the
 * statically exported HTML free of state read from localStorage, so hydration
 * can never mismatch.
 */
export default function Providers({ children }: ProvidersProps) {
  const [store] = useState<AppStore>(() => makeStore());
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  if (!mounted) {
    return (
      <div
        aria-hidden="true"
        className="flex min-h-screen items-center justify-center bg-slate-50"
      />
    );
  }

  return <Provider store={store}>{children}</Provider>;
}
