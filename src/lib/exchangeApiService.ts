import ccxt from "ccxt";
import type { ExchangeInfo, RequiredCredentials } from "@/lib/types";

const defaultApiCredentials: RequiredCredentials = {
  apiKey: true,
  secret: true,
  uid: false,
  password: false,
};

export interface ExchangeConfig {
  exchangeId?: string;
  apiKey?: string;
  secret?: string;
  uid?: string;
  password?: string;
  proxy?: string | false | null;
}

interface ExchangeHas {
  privateAPI?: boolean;
  fetchBalance?: boolean;
  CORS?: boolean;
}

interface ExchangeBalanceInfo {
  error?: unknown;
  [key: string]: unknown;
}

export interface ExchangeBalance {
  info?: ExchangeBalanceInfo;
  total?: Record<string, number>;
  free?: Record<string, number>;
  used?: Record<string, number>;
  [key: string]: unknown;
}

export interface ExchangeInstance {
  id?: string;
  name?: string;
  has?: ExchangeHas;
  requiredCredentials?: RequiredCredentials;
  fetchBalance: () => Promise<ExchangeBalance>;
}

type ExchangeConstructor = new (config?: Record<string, unknown>) => ExchangeInstance;

export interface ExchangeApiService {
  fetchExchangeAccountBalance: (
    exchangeId: string,
    apiCredentials?: ExchangeConfig,
  ) => Promise<ExchangeBalance>;
  testExchangeConnection: (
    exchangeId: string,
    apiCredentials?: ExchangeConfig,
  ) => Promise<ExchangeBalance>;
  getExchangesList: () => ExchangeInfo[];
  getExchangeInstance: (exchangeId: string, config?: ExchangeConfig) => ExchangeInstance | false;
  getExchangeRequiredCredentialsList: (exchangeId?: string) => RequiredCredentials;
}

const CREDENTIAL_FIELDS = ["apiKey", "secret", "uid", "password"] as const;

const ccxtRegistry = ccxt as unknown as Record<string, unknown>;

const getExchangeIds = (): readonly string[] => {
  const exchanges = (ccxt as unknown as { exchanges?: unknown }).exchanges;
  if (!Array.isArray(exchanges)) return [];
  return exchanges.filter((id): id is string => typeof id === "string");
};

const getExchangeConstructor = (exchangeId: unknown): ExchangeConstructor | null => {
  if (typeof exchangeId !== "string" || exchangeId.length === 0) return null;

  const exchangeIds = getExchangeIds();
  if (exchangeIds.length > 0 && !exchangeIds.includes(exchangeId)) {
    return null;
  }

  if (!Object.prototype.hasOwnProperty.call(ccxtRegistry, exchangeId)) {
    return null;
  }

  const candidate = ccxtRegistry[exchangeId];
  if (typeof candidate !== "function") return null;

  return candidate as ExchangeConstructor;
};

const sanitizeExchangeConfig = (config?: ExchangeConfig): Record<string, unknown> => {
  const sanitized: Record<string, unknown> = {};
  if (!config || typeof config !== "object") return sanitized;

  for (const field of CREDENTIAL_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(config, field)) continue;
    const value = config[field];
    if (typeof value === "string") {
      sanitized[field] = value;
    }
  }

  if (Object.prototype.hasOwnProperty.call(config, "proxy")) {
    const proxy = config.proxy;
    if (typeof proxy === "string" && proxy.trim().length > 0) {
      sanitized.proxy = proxy;
    }
  }

  return sanitized;
};

const exchangeIsCompatible = (exchangeInstance: ExchangeInstance): boolean =>
  Boolean(exchangeInstance.has?.privateAPI && exchangeInstance.has?.fetchBalance);

/**
 * Get instance of exchange api service.
 */
export default function getExchangeApiService(): ExchangeApiService {
  /**
   * Instantiate exchange.
   * @param exchangeId
   * @param config Api credentials, proxy etc.
   */
  const getExchangeInstance = (
    exchangeId: string,
    config?: ExchangeConfig,
  ): ExchangeInstance | false => {
    const ExchangeClass = getExchangeConstructor(exchangeId);
    if (!ExchangeClass) {
      return false;
    }

    return new ExchangeClass(sanitizeExchangeConfig(config));
  };

  /**
   * Fetch balance of target account.
   */
  const fetchExchangeAccountBalance = async (
    exchangeId: string,
    apiCredentials?: ExchangeConfig,
  ): Promise<ExchangeBalance> => {
    const exchangeInstance = getExchangeInstance(exchangeId, apiCredentials);

    if (!exchangeInstance) {
      throw new Error(`Exchange ${String(exchangeId)} is not supported`);
    }

    const data = await exchangeInstance.fetchBalance();

    // Some exchanges return 200 even when they are failure. This check tries to detect those failures
    const error = data?.info?.error;
    if (error) {
      throw new Error(
        typeof error === "string"
          ? error
          : error instanceof Error
            ? error.message
            : "Exchange API error",
      );
    }

    return data;
  };

  /**
   * Test connection to target exchange private api by trying to fetch account balance.
   */
  const testExchangeConnection = async (
    exchangeId: string,
    apiCredentials?: ExchangeConfig,
  ): Promise<ExchangeBalance> => {
    return fetchExchangeAccountBalance(exchangeId, apiCredentials);
  };

  /**
   * Get list of supported exchanges.
   */
  const getExchangesList = (): ExchangeInfo[] => {
    const exchanges: ExchangeInfo[] = [];

    for (const exchangeId of getExchangeIds()) {
      const exchangeInstance = getExchangeInstance(exchangeId);
      if (exchangeInstance && exchangeIsCompatible(exchangeInstance)) {
        exchanges.push({
          id: exchangeInstance.id ?? exchangeId,
          name: exchangeInstance.name ?? exchangeId,
        });
      }
    }

    return exchanges;
  };

  /**
   * Get api credentials requirements.
   */
  const getExchangeRequiredCredentialsList = (exchangeId?: string): RequiredCredentials => {
    if (exchangeId) {
      const instance = getExchangeInstance(exchangeId);
      if (instance && instance.requiredCredentials) {
        return { ...instance.requiredCredentials };
      }
    }

    return { ...defaultApiCredentials };
  };

  return {
    fetchExchangeAccountBalance,
    testExchangeConnection,
    getExchangesList,
    getExchangeInstance,
    getExchangeRequiredCredentialsList,
  };
}
