import { APP_NAME } from "@/lib/constants";

export interface NavbarProps {
  showUpdate?: boolean;
  showBackButton?: boolean;
  refresh?: () => void;
  isActiveFilter?: boolean | string | null;
  handleResetFilter?: () => void;
  burgerIsActive?: boolean;
  handleToggleBurgerMenu?: () => void;
  openSettingsModal?: () => void;
}

const secondaryButtonClassName =
  "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";

export default function Navbar({
  showUpdate = false,
  showBackButton = true,
  refresh,
  isActiveFilter,
  handleResetFilter,
  burgerIsActive = false,
  handleToggleBurgerMenu,
  openSettingsModal,
}: NavbarProps) {
  const closeMenuIfOpen = () => {
    if (burgerIsActive) {
      handleToggleBurgerMenu?.();
    }
  };

  const handleBackToAll = () => {
    handleResetFilter?.();
    closeMenuIfOpen();
  };

  const handleOpenSettings = () => {
    openSettingsModal?.();
    closeMenuIfOpen();
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur">
      <div className="relative mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 ring-1 ring-emerald-500/20"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 17l5-5 4 4 8-8" />
              <path d="M15 8h5v5" />
            </svg>
          </span>
          <strong className="truncate text-base font-semibold tracking-tight text-slate-900">
            {APP_NAME}
          </strong>
        </div>

        <button
          type="button"
          aria-label="Toggle navigation menu"
          aria-expanded={burgerIsActive}
          aria-controls="app-navbar-menu"
          onClick={handleToggleBurgerMenu}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:hidden"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            {burgerIsActive ? (
              <path d="M6 6l12 12M18 6L6 18" />
            ) : (
              <path d="M4 7h16M4 12h16M4 17h16" />
            )}
          </svg>
        </button>

        <nav
          id="app-navbar-menu"
          aria-label="Main navigation"
          className={`${
            burgerIsActive ? "flex" : "hidden"
          } absolute inset-x-0 top-14 flex-col items-stretch gap-2 border-b border-slate-200 bg-white p-4 shadow-lg sm:static sm:flex sm:flex-row sm:items-center sm:justify-end sm:gap-2 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none`}
        >
          {showBackButton && isActiveFilter && (
            <button
              type="button"
              onClick={handleBackToAll}
              className={secondaryButtonClassName}
            >
              back to all
            </button>
          )}
          {showUpdate && (
            <button
              type="button"
              onClick={refresh}
              className="inline-flex items-center justify-center rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-amber-950 shadow-sm transition hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
            >
              UPDATE APP
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenSettings}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h.01a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51h.01a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v.01a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
            </svg>
            Options
          </button>
        </nav>
      </div>
    </header>
  );
}
