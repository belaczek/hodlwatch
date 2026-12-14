"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { ExchangeInfo, RequiredCredentials } from "@/lib/types";

export interface ExchangeCredentialsInput {
  apiKey?: string;
  secret?: string;
  uid?: string;
  password?: string;
  proxy?: string;
  [key: string]: unknown;
}

export interface ExchangeInstanceLike {
  has?: {
    CORS?: boolean;
    privateAPI?: boolean;
    fetchBalance?: boolean;
    [key: string]: unknown;
  };
  requiredCredentials?: RequiredCredentials;
  [key: string]: unknown;
}

export interface ExchangeApiService {
  fetchExchangeAccountBalance: (
    exchangeId: string,
    apiCredentials: ExchangeCredentialsInput,
  ) => Promise<unknown>;
  testExchangeConnection: (
    exchangeId: string,
    apiCredentials: ExchangeCredentialsInput,
  ) => Promise<unknown>;
  getExchangesList: () => ExchangeInfo[];
  getExchangeInstance: (
    exchangeId: string,
    config?: ExchangeCredentialsInput,
  ) => ExchangeInstanceLike | false | null | undefined;
  getExchangeRequiredCredentialsList: (
    exchangeId: string,
  ) => RequiredCredentials | undefined;
}

/**
 * Lazily loads the exchange API service (and ccxt with it) on the client.
 * Returns null until the module has loaded.
 */
export function useExchangeApiService(): ExchangeApiService | null {
  const [service, setService] = useState<ExchangeApiService | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadService = async () => {
      try {
        const { default: getExchangeApiService } =
          await import("@/lib/exchangeApiService");
        const instance = await getExchangeApiService();
        if (!cancelled) {
          setService(instance as unknown as ExchangeApiService);
        }
      } catch {
        if (!cancelled) {
          setService(null);
          toast.error("Failed to load exchange integration", {
            action: {
              label: "Reload",
              onClick: () => window.location.reload(),
            },
          });
        }
      }
    };

    void loadService();

    return () => {
      cancelled = true;
    };
  }, []);

  return service;
}

export default useExchangeApiService;
