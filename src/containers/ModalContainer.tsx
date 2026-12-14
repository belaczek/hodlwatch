"use client";

import { useCallback } from "react";
import {
  closeModal,
  modalPropsSelector,
  modalTypeSelector,
} from "@/store/modules/modals";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { MODAL_TYPES } from "@/lib/constants";
import ResetAppModal from "@/containers/modals/ResetAppModal";
import SettingsModal from "@/containers/modals/SettingsModal";
import DeleteExchangeApiModal from "@/containers/modals/DeleteExchangeApiModal";
import ImportSettingsConfirmModal from "@/containers/modals/ImportSettingsConfirmModal";

function getModalProps(rawProps: unknown): Record<string, unknown> {
  if (rawProps && typeof rawProps === "object") {
    return { ...(rawProps as Record<string, unknown>) };
  }
  return {};
}

function getOnSubmit(
  props: Record<string, unknown>,
): (() => void | Promise<void>) | undefined {
  const candidate = props.onSubmit;
  return typeof candidate === "function"
    ? (candidate as () => void | Promise<void>)
    : undefined;
}

/**
 * Renders whichever modal is currently active in the store.
 */
export default function ModalContainer() {
  const dispatch = useAppDispatch();
  const modalType = useAppSelector(modalTypeSelector);
  const rawModalProps = useAppSelector(modalPropsSelector);

  const handleClose = useCallback(() => {
    dispatch(closeModal());
  }, [dispatch]);

  if (!modalType) {
    return null;
  }

  const modalProps = getModalProps(rawModalProps);

  switch (modalType) {
    case MODAL_TYPES.RESET_APP_MODAL:
      return <ResetAppModal closeModal={handleClose} />;
    case MODAL_TYPES.SETTINGS_MODAL:
      return <SettingsModal closeModal={handleClose} />;
    case MODAL_TYPES.DELETE_EXCHANGE_API: {
      const exchangeName =
        typeof modalProps.exchangeName === "string"
          ? modalProps.exchangeName
          : "";
      return (
        <DeleteExchangeApiModal
          closeModal={handleClose}
          exchangeName={exchangeName}
          onSubmit={getOnSubmit(modalProps)}
        />
      );
    }
    case MODAL_TYPES.IMPORT_SETTINGS_MODAL:
      return (
        <ImportSettingsConfirmModal
          closeModal={handleClose}
          onSubmit={getOnSubmit(modalProps)}
        />
      );
    default:
      return null;
  }
}
