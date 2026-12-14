"use client";

import { useState } from "react";
import ModalWrapper from "./ModalWrapper";

export interface DeleteExchangeApiModalProps {
  closeModal: () => void;
  exchangeName?: string;
  onSubmit?: () => void | Promise<void>;
}

export default function DeleteExchangeApiModal({
  closeModal,
  exchangeName,
  onSubmit,
}: DeleteExchangeApiModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleSubmit = async () => {
    if (isDeleting) {
      return;
    }
    setIsDeleting(true);
    try {
      await onSubmit?.();
    } catch {
      // The calling container reports failures; always close the dialog.
    } finally {
      setIsDeleting(false);
      closeModal();
    }
  };

  return (
    <ModalWrapper onClose={closeModal} label="Delete exchange">
      <div className="px-1 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600 ring-1 ring-red-100">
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
            <path d="M3 6h18" />
            <path d="M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2" />
            <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
            <path d="M10 11v6M14 11v6" />
          </svg>
        </div>
        <p className="mb-6 leading-relaxed font-semibold text-slate-800">
          Are you sure you want to delete <strong>{exchangeName}</strong> with
          all its data?
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              void handleSubmit();
            }}
            disabled={isDeleting}
            className="inline-flex items-center justify-center rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:opacity-70"
          >
            delete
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
