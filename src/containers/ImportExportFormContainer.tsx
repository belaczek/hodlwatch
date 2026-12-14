"use client";

import { useState, type ChangeEvent, type FocusEvent } from "react";
import { toast } from "sonner";
import {
  exportStoreData,
  importStoreData,
  isStringValidExport,
} from "@/lib/localStorage";
import { openModal } from "@/store/modules/modals";
import { useAppDispatch } from "@/store/hooks";
import { MODAL_TYPES } from "@/lib/constants";
import Spinner from "@/components/Spinner";

const errorHelpClassName = "mt-1.5 text-xs font-medium text-red-600";
const labelClassName = "mb-1.5 block text-sm font-medium text-slate-700";
const secondaryButtonClassName =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-70";
const inputClassName =
  "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none";

export default function ImportExportFormContainer() {
  const dispatch = useAppDispatch();

  const [importString, setImportString] = useState("");
  const [importPassphrase, setImportPassphrase] = useState("");
  const [exportString, setExportString] = useState("");
  const [exportPassphrase, setExportPassphrase] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isCheckingImport, setIsCheckingImport] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setImportString(event.target.value);
    if (importError) {
      setImportError(null);
    }
  };

  const handleImportPassphraseChange = (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    setImportPassphrase(event.target.value);
    if (importError) {
      setImportError(null);
    }
  };

  const handleExportPassphraseChange = (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    setExportPassphrase(event.target.value);
    setExportString("");
    setExportError(null);
  };

  const handleFocus = (event: FocusEvent<HTMLTextAreaElement>) => {
    event.currentTarget.select();
  };

  const handleGetExportString = async () => {
    if (isExporting) {
      return;
    }
    setIsExporting(true);
    setExportError(null);
    try {
      const value = await exportStoreData(exportPassphrase);
      setExportString(value);
    } catch {
      setExportString("");
      setExportError("Unable to generate export string");
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportStoreData = async () => {
    if (isCheckingImport) {
      return;
    }
    const value = importString.trim();
    if (!value) {
      setImportError("Invalid import string");
      return;
    }

    setIsCheckingImport(true);
    setImportError(null);
    try {
      const isValid = await isStringValidExport(value, importPassphrase);
      if (!isValid) {
        setImportError("Invalid import string");
        return;
      }

      dispatch(
        openModal(MODAL_TYPES.IMPORT_SETTINGS_MODAL, {
          onSubmit: async () => {
            try {
              const imported = await importStoreData(value, importPassphrase);
              if (!imported) {
                setImportError("Invalid import string");
                toast.error("Invalid import string");
                return;
              }
              window.location.reload();
            } catch {
              setImportError("Invalid import string");
              toast.error("Invalid import string");
            }
          },
        }),
      );
    } catch {
      setImportError("Invalid import string");
    } finally {
      setIsCheckingImport(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="import-string" className={labelClassName}>
          import data
        </label>
        <textarea
          id="import-string"
          name="importString"
          rows={3}
          value={importString}
          placeholder="Paste your exported settings"
          onChange={handleChange}
          aria-invalid={importError ? true : undefined}
          aria-describedby={importError ? "import-string-error" : undefined}
          className={`block w-full resize-y rounded-lg border bg-white px-3 py-2 font-mono text-xs break-all text-slate-900 shadow-sm transition placeholder:font-sans placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none ${
            importError
              ? "border-red-400 focus:border-red-500"
              : "border-slate-300 focus:border-emerald-500"
          }`}
        />
        {importError && (
          <p
            id="import-string-error"
            role="alert"
            className={errorHelpClassName}
          >
            {importError}
          </p>
        )}
        <div className="mt-3">
          <label htmlFor="import-passphrase" className={labelClassName}>
            import passphrase (optional)
          </label>
          <input
            id="import-passphrase"
            name="importPassphrase"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={importPassphrase}
            onChange={handleImportPassphraseChange}
            placeholder="leave empty for legacy unprotected exports"
            className={inputClassName}
          />
        </div>
        <div className="mt-2.5">
          <button
            type="button"
            onClick={() => {
              void handleImportStoreData();
            }}
            disabled={isCheckingImport}
            className={secondaryButtonClassName}
          >
            {isCheckingImport && <Spinner className="text-slate-500" />}
            import
          </button>
        </div>
      </div>

      <div>
        <span className={labelClassName}>export data</span>
        <div className="mt-2">
          <label htmlFor="export-passphrase" className={labelClassName}>
            export passphrase (optional)
          </label>
          <input
            id="export-passphrase"
            name="exportPassphrase"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={exportPassphrase}
            onChange={handleExportPassphraseChange}
            placeholder="set a passphrase to protect the export"
            className={inputClassName}
          />
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            Exports are encrypted locally. Set a passphrase to protect the
            exported string; without one, anyone who has the string can decrypt
            it.
          </p>
        </div>
        <div className="mt-2.5">
          <button
            type="button"
            onClick={() => {
              void handleGetExportString();
            }}
            disabled={isExporting}
            className={secondaryButtonClassName}
          >
            {isExporting && <Spinner className="text-slate-500" />}
            generate export string
          </button>
        </div>
        {exportError && (
          <p role="alert" className={errorHelpClassName}>
            {exportError}
          </p>
        )}
        {exportString.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <p className="text-xs leading-relaxed text-slate-500">
              Use the following string to import your api keys into another app
              instance
            </p>
            <textarea
              readOnly
              aria-label="Exported settings string"
              value={exportString}
              onClick={(event) => event.currentTarget.select()}
              onFocus={handleFocus}
              rows={4}
              className="block w-full resize-y rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs break-all text-slate-700 shadow-inner focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
          </div>
        )}
      </div>
    </div>
  );
}
