"use client";

import { useCallback, useMemo, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { DEFAULT_PROXY_URL } from "@/lib/constants";
import { isValidProxyUrl, normalizeProxyUrl } from "@/lib/proxyUrl";

export { isValidProxyUrl, normalizeProxyUrl } from "@/lib/proxyUrl";
import { useExchangeApiService } from "@/hooks/useExchangeApiService";
import type { ExchangeCredentialsInput } from "@/hooks/useExchangeApiService";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { deleteApiKeys, saveApiCredentials } from "@/store/actions";
import {
  activeProxySelector,
  apiKeysByIdSelector,
} from "@/store/modules/apiKeys";
import { exchangeByIdSelector } from "@/store/modules/exchanges";
import { openModal } from "@/store/modules/modals";
import { unusedExchangesListSelector } from "@/store/selectors";

export const defaultErrorMessage =
  "Error while trying to connect to exchange. Please check your credentials and try again.";

export const invalidProxyMessage =
  "Proxy URL must use https:// or http://localhost / http://127.0.0.1";

export interface ExchangeApiFormProps {
  editExchangeId?: string | null;
  onCancel: () => void;
  onSuccess?: () => void;
}

interface FormState {
  exchangeId: string | null;
  apiKey: string;
  secret: string;
  uid: string;
  password: string;
  useProxy: boolean;
  proxy: string;
}

interface RequiredFields {
  apiKey: boolean;
  secret: boolean;
  uid: boolean;
  password: boolean;
}

const defaultRequiredFields: RequiredFields = {
  apiKey: true,
  secret: true,
  uid: false,
  password: false,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const readString = (value: unknown): string =>
  typeof value === "string" ? value : "";

const buildInitialFormState = (
  editExchangeId?: string | null,
  apiKeys?: unknown,
): FormState => {
  const credentials = isRecord(apiKeys) ? apiKeys : {};
  const savedProxy = readString(credentials.proxy);
  return {
    exchangeId: editExchangeId ?? null,
    apiKey: readString(credentials.apiKey),
    secret: readString(credentials.secret),
    uid: readString(credentials.uid),
    password: readString(credentials.password),
    useProxy: savedProxy.length > 0,
    proxy: savedProxy || DEFAULT_PROXY_URL,
  };
};

const inputClassName =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30";
const labelClassName = "block text-sm font-medium text-slate-700";
const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButtonClassName =
  "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";
const textButtonClassName =
  "inline-flex items-center justify-center rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600";

export default function ExchangeApiForm({
  editExchangeId,
  onCancel,
  onSuccess,
}: ExchangeApiFormProps) {
  const dispatch = useAppDispatch();
  const service = useExchangeApiService();

  const unusedExchangesState: unknown = useAppSelector(
    unusedExchangesListSelector,
  );
  const unusedExchanges = useMemo(() => {
    if (!Array.isArray(unusedExchangesState)) {
      return [];
    }
    return unusedExchangesState.filter(isRecord).flatMap((exchange) => {
      const id = readString(exchange.id);
      const name = readString(exchange.name);
      if (!id) {
        return [];
      }
      return [{ id, name: name || id }];
    });
  }, [unusedExchangesState]);

  const editingExchangeState: unknown = useAppSelector((state) =>
    editExchangeId ? exchangeByIdSelector(editExchangeId)(state) : undefined,
  );
  const editingExchangeName = isRecord(editingExchangeState)
    ? readString(editingExchangeState.name)
    : "";

  const apiKeys: unknown = useAppSelector((state) =>
    editExchangeId ? apiKeysByIdSelector(editExchangeId)(state) : undefined,
  );

  const activeGlobalProxyState: unknown = useAppSelector(activeProxySelector);
  const activeGlobalProxy =
    typeof activeGlobalProxyState === "string" &&
    activeGlobalProxyState.length > 0
      ? activeGlobalProxyState
      : undefined;

  const [formData, setFormData] = useState<FormState>(() =>
    buildInitialFormState(editExchangeId, apiKeys),
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const { formFields, proxyRequired } = useMemo(() => {
    if (!service || !formData.exchangeId) {
      return { formFields: defaultRequiredFields, proxyRequired: false };
    }
    try {
      const required = service.getExchangeRequiredCredentialsList(
        formData.exchangeId,
      );
      const instance = service.getExchangeInstance(formData.exchangeId);
      return {
        formFields: {
          apiKey: Boolean(required?.apiKey),
          secret: Boolean(required?.secret),
          uid: Boolean(required?.uid),
          password: Boolean(required?.password),
        },
        proxyRequired: instance ? !instance.has?.CORS : false,
      };
    } catch {
      return { formFields: defaultRequiredFields, proxyRequired: false };
    }
  }, [service, formData.exchangeId]);

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const target = event.target;
      const name = target.name;

      if (target instanceof HTMLInputElement && target.type === "checkbox") {
        if (name === "useProxy") {
          const checked = target.checked;
          setFormData((prev) => ({ ...prev, useProxy: checked }));
        }
        return;
      }

      const value = target.value;
      setFormData((prev) => {
        switch (name) {
          case "exchangeId":
            return { ...prev, exchangeId: value || null };
          case "apiKey":
            return { ...prev, apiKey: value };
          case "secret":
            return { ...prev, secret: value };
          case "uid":
            return { ...prev, uid: value };
          case "password":
            return { ...prev, password: value };
          case "proxy":
            return { ...prev, proxy: value };
          default:
            return prev;
        }
      });
    },
    [],
  );

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (submitting || !service) {
        return;
      }

      const { exchangeId, useProxy, proxy, apiKey, secret, uid, password } =
        formData;

      if (!exchangeId) {
        return;
      }

      const trimmedProxy = proxy.trim();
      if (useProxy && !isValidProxyUrl(trimmedProxy)) {
        setSubmitError(invalidProxyMessage);
        return;
      }

      setSubmitting(true);
      setSubmitError(null);

      const resolvedProxy = useProxy
        ? normalizeProxyUrl(trimmedProxy)
        : activeGlobalProxy;
      const credentials: ExchangeCredentialsInput = {
        apiKey,
        secret,
        uid,
        password,
        proxy: resolvedProxy,
      };

      try {
        // Test the connection with the resolved credentials before persisting them.
        await service.testExchangeConnection(exchangeId, credentials);
        setSubmitting(false);
        setSubmitError(null);
        void dispatch(saveApiCredentials({ exchangeId, ...credentials }));
        onSuccess?.();
      } catch {
        setSubmitting(false);
        setSubmitError(defaultErrorMessage);
      }
    },
    [activeGlobalProxy, dispatch, formData, onSuccess, service, submitting],
  );

  const handleDelete = useCallback(() => {
    if (!editExchangeId) {
      return;
    }
    dispatch(
      openModal("DELETE_EXCHANGE_API", {
        exchangeName: editingExchangeName,
        onSubmit: () => {
          onCancel();
          void dispatch(deleteApiKeys(editExchangeId));
        },
      }),
    );
  }, [dispatch, editExchangeId, editingExchangeName, onCancel]);

  if (!service) {
    return (
      <p role="status" className="py-2 text-sm text-slate-500">
        Loading exchange integration...
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} autoComplete="off">
      <div className="space-y-4">
        <div className="space-y-1">
          <label
            className={labelClassName}
            htmlFor={editExchangeId ? undefined : "exchangeId"}
          >
            exchange
          </label>
          {editExchangeId ? (
            <p className="text-lg font-semibold text-slate-900">
              {editingExchangeName}
            </p>
          ) : (
            <select
              id="exchangeId"
              name="exchangeId"
              value={formData.exchangeId ?? ""}
              onChange={handleChange}
              required
              className={inputClassName}
            >
              <option value="" disabled>
                select exchange
              </option>
              {unusedExchanges.map(({ name, id }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>

        {formFields.apiKey && (
          <div className="space-y-1">
            <label className={labelClassName} htmlFor="apiKey">
              public api key
            </label>
            <input
              id="apiKey"
              name="apiKey"
              type="text"
              placeholder="Public api key"
              required
              autoComplete="off"
              spellCheck={false}
              value={formData.apiKey}
              onChange={handleChange}
              className={inputClassName}
            />
          </div>
        )}

        {formFields.secret && (
          <div className="space-y-1">
            <label className={labelClassName} htmlFor="secret">
              private api key (secret)
            </label>
            <input
              id="secret"
              name="secret"
              type="password"
              placeholder="secret"
              required
              autoComplete="off"
              spellCheck={false}
              value={formData.secret}
              onChange={handleChange}
              className={inputClassName}
            />
          </div>
        )}

        {formFields.uid && (
          <div className="space-y-1">
            <label className={labelClassName} htmlFor="uid">
              client ID
            </label>
            <input
              id="uid"
              name="uid"
              type="text"
              placeholder="uid"
              required
              autoComplete="off"
              spellCheck={false}
              value={formData.uid}
              onChange={handleChange}
              className={inputClassName}
            />
          </div>
        )}

        {formFields.password && (
          <div className="space-y-1">
            <label className={labelClassName} htmlFor="password">
              password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              placeholder="password"
              required
              autoComplete="off"
              spellCheck={false}
              value={formData.password}
              onChange={handleChange}
              className={inputClassName}
            />
          </div>
        )}

        <div className="space-y-2">
          <span className={labelClassName}>advanced</span>
          <div className="flex items-center gap-2">
            <input
              id="useProxySwitch"
              type="checkbox"
              name="useProxy"
              checked={formData.useProxy}
              onChange={handleChange}
              className="h-4 w-4 rounded border-slate-300 accent-blue-600"
            />
            <label htmlFor="useProxySwitch" className="text-sm text-slate-700">
              enable proxy
            </label>
          </div>
          {formData.useProxy && (
            <div className="space-y-2">
              <input
                id="proxy"
                name="proxy"
                type="text"
                placeholder="proxy url"
                aria-label="proxy url"
                value={formData.proxy}
                onChange={handleChange}
                required
                autoComplete="off"
                spellCheck={false}
                className={inputClassName}
              />
              <p className="text-xs text-slate-500">
                <strong>{DEFAULT_PROXY_URL}</strong> is the bundled local CORS
                proxy. Start it with <code>pnpm cors-server</code>.
              </p>
              <p className="text-xs text-red-600">
                WARNING: using proxy server of any third party may pose a safety
                risk as proxy provider may have access to all your requests
                content
              </p>
            </div>
          )}
        </div>

        {submitError && (
          <div role="alert" className="space-y-3">
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {submitError}
            </p>
            {formData.useProxy || proxyRequired ? null : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                TIP: If you receive an error repatedly, try enabling and setting
                up a proxy server to avoid issues with{" "}
                <a
                  href="https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline"
                >
                  CORS
                </a>
              </p>
            )}
          </div>
        )}

        {proxyRequired && !formData.useProxy ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            This exchange API might require enabling proxy to avoid issues with{" "}
            <a
              href="https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium underline"
            >
              CORS
            </a>
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={submitting}
            aria-busy={submitting}
            className={primaryButtonClassName}
          >
            save
          </button>
          <button
            type="button"
            onClick={onCancel}
            className={secondaryButtonClassName}
          >
            cancel
          </button>
          {editExchangeId && (
            <button
              type="button"
              onClick={handleDelete}
              className={textButtonClassName}
            >
              delete
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
