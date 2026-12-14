"use client";

import { useState } from "react";
import ModalWrapper from "./ModalWrapper";

export interface ImportSettingsConfirmModalProps {
  closeModal: () => void;
  onSubmit?: () => void | Promise<void>;
}

export default function ImportSettingsConfirmModal({
  closeModal,
  onSubmit,
}: ImportSettingsConfirmModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    try {
      await onSubmit?.();
    } catch {
      // The import form surfaces errors to the user.
    } finally {
      setIsSubmitting(false);
      closeModal();
    }
  };

  return (
    <ModalWrapper onClose={closeModal} label="Import settings confirmation">
      <div className="px-1 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-100">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-6 w-6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
            <path d="M10.3 3.6L2.6 17a2 2 0 001.7 3h15.4a2 2 0 001.7-3L13.7 3.6a2 2 0 00-3.4 0z" />
          </svg>
        </div>
        <p className="mb-2 leading-relaxed font-semibold text-slate-800">
          Importing new settings will rewrite all current settings.
        </p>
        <p className="mb-6 leading-relaxed font-semibold text-slate-800">
          Are you sure you want to continue?
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              void handleConfirm();
            }}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-amber-950 shadow-sm transition hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:cursor-not-allowed disabled:opacity-70"
          >
            confirm import
          </button>
          <button
            type="button"
            onClick={closeModal}
            className="inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            cancel
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
}
