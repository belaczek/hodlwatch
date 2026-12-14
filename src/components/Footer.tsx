import { APP_NAME } from "@/lib/constants";

const linkClassName =
  "font-medium text-emerald-700 underline-offset-2 transition hover:text-emerald-800 hover:underline";

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white/70">
      <div className="mx-auto max-w-7xl px-4 py-6 text-center text-sm leading-relaxed text-slate-500 sm:px-6 lg:px-8">
        <p>
          <strong className="font-semibold text-slate-700">{APP_NAME}</strong>{" "}
          made by{" "}
          <a
            href="https://tomasbelada.com"
            target="_blank"
            rel="noopener noreferrer"
            className={linkClassName}
          >
            Tomas Belada
          </a>
        </p>
        <p>
          Price data powered by{" "}
          <a
            href="https://min-api.cryptocompare.com/"
            target="_blank"
            rel="noopener noreferrer"
            className={linkClassName}
          >
            CryptoCompare
          </a>
        </p>
        <p>
          The source code is available on{" "}
          <a
            href="https://github.com/belaczek/hodlwatch"
            target="_blank"
            rel="noopener noreferrer"
            className={linkClassName}
          >
            GitHub
          </a>
          . Feel free to fork, raise an issue or just leave a star.
        </p>
      </div>
    </footer>
  );
}
