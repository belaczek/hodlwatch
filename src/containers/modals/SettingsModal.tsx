"use client";

import type { ChangeEvent } from "react";
import ModalWrapper from "./ModalWrapper";
import ImportExportFormContainer from "@/containers/ImportExportFormContainer";
import { openModal } from "@/store/modules/modals";
import { changeQuoteCurrency } from "@/store/actions";
import { quoteSymbolSelector } from "@/store/modules/core";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  MODAL_TYPES,
  QUOTE_SYMBOL_LIST,
  DEFAULT_QUOTE_SYMBOL,
  type QuoteSymbol,
} from "@/lib/constants";

export interface SettingsModalProps {
  closeModal: () => void;
}

const isQuoteSymbol = (value: string): value is QuoteSymbol =>
  (QUOTE_SYMBOL_LIST as readonly string[]).includes(value);

export default function SettingsModal({ closeModal }: SettingsModalProps) {
  const dispatch = useAppDispatch();
  const quoteSymbol = useAppSelector(quoteSymbolSelector);

  const handleChangeQuoteCurrency = (event: ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value;
    if (isQuoteSymbol(value)) {
      void dispatch(changeQuoteCurrency(value));
    }
  };

  const openResetModal = () => {
    dispatch(openModal(MODAL_TYPES.RESET_APP_MODAL));
  };

  return (
    <ModalWrapper onClose={closeModal} label="Settings">
      <div className="space-y-6 text-left">
        <h2 className="pr-8 text-xl font-semibold tracking-tight text-slate-900">
          settings
        </h2>

        <div>
          <label
            htmlFor="quote-currency"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            quote currency
          </label>
          <select
            id="quote-currency"
            value={quoteSymbol ?? DEFAULT_QUOTE_SYMBOL}
            onChange={handleChangeQuoteCurrency}
            required
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
          >
            {QUOTE_SYMBOL_LIST.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <ImportExportFormContainer />

        <div className="border-t border-slate-200 pt-5">
          <span className="mb-2 block text-sm font-medium text-slate-700">
            reset App
          </span>
          <button
            type="button"
            onClick={openResetModal}
            className="inline-flex items-center justify-center rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            RESET
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
}
