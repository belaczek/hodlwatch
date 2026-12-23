import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { APP_NAME } from "@/lib/constants";
import { appStateSelector, setAppInitialized } from "@/store/modules/core";
import { startDemo } from "@/store/actions";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import Spinner from "@/components/Spinner";

export default function IntroPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const appIsInitialized = useAppSelector(appStateSelector);
  const [loadingMode, setLoadingMode] = useState<"live" | "demo" | null>(null);

  useEffect(() => {
    if (appIsInitialized) {
      void navigate({ to: "/app", replace: true });
    }
  }, [appIsInitialized, navigate]);

  const handleLoadApp = () => {
    if (loadingMode) {
      return;
    }
    setLoadingMode("live");
    dispatch(setAppInitialized());
  };

  const handleLoadDemo = () => {
    if (loadingMode) {
      return;
    }
    setLoadingMode("demo");
    void dispatch(startDemo());
  };

  if (appIsInitialized) {
    return null;
  }

  return (
    <div className="intro-backdrop flex min-h-screen flex-col">
      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-xl text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 shadow-sm ring-1 ring-emerald-500/20">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="h-8 w-8"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 17l5-5 4 4 8-8" />
              <path d="M15 8h5v5" />
            </svg>
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            {APP_NAME}
          </h1>
          <p className="mt-3 text-base text-slate-600 sm:text-lg">
            cryptocurrency portfolio tracking app
          </p>
          <div className="mt-8 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={handleLoadApp}
              disabled={loadingMode !== null}
              className="inline-flex min-w-40 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loadingMode === "live" && <Spinner className="text-white" />}
              start using
            </button>
            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={loadingMode !== null}
              className="inline-flex min-w-40 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loadingMode === "demo" && <Spinner className="text-slate-500" />}
              explore demo
            </button>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            the demo uses sample exchanges, holdings and simulated prices. no exchange keys needed.
          </p>
        </div>
      </main>
      <footer className="px-4 pb-8 text-center text-sm text-slate-500 sm:px-6">
        <p>{APP_NAME} uses browsers local storage to ensure its functionality</p>
      </footer>
    </div>
  );
}
