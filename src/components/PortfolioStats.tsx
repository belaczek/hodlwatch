import type { TimeFrameId } from "@/lib/constants";
import { TIME_FRAMES } from "@/lib/constants";
import { roundValue } from "@/lib/calcFloat";

export interface PortfolioPerformance {
  absolute?: number;
  relative?: number;
}

export interface PortfolioStatsProps {
  marketValue?: number | string;
  quoteSymbol: string;
  exchangeFilterName?: string | null;
  symbolFilter?: string | null;
  symbolCurrentPrice?: number | string | null;
  activeTimeFrame: TimeFrameId;
  portfolioPerformance?: PortfolioPerformance | null;
  tfLongName?: string;
}

interface PerformanceValueProps {
  value: number;
  symbol?: string;
}

const PerformanceValue = ({ value, symbol = "%" }: PerformanceValueProps) => (
  <span>
    {value >= 0 && "+"}
    {value} {symbol}
  </span>
);

export default function PortfolioStats({
  marketValue,
  quoteSymbol,
  exchangeFilterName,
  symbolFilter,
  symbolCurrentPrice,
  activeTimeFrame,
  portfolioPerformance,
  tfLongName: tfLongNameProp,
}: PortfolioStatsProps) {
  const tfLongName =
    tfLongNameProp ?? TIME_FRAMES[activeTimeFrame]?.longName ?? "";
  const performanceAbs = portfolioPerformance?.absolute ?? 0;
  const performancePerc = portfolioPerformance?.relative;
  const roundedMarketValue = roundValue(marketValue ?? 0);
  const detailText = [exchangeFilterName, symbolFilter]
    .filter((part): part is string => Boolean(part))
    .join(" ");

  return (
    <div className="flex flex-wrap items-start justify-around gap-6 rounded-xl border border-slate-200 bg-white px-4 py-5 text-center shadow-sm sm:gap-8 sm:px-6">
      {symbolFilter || exchangeFilterName ? (
        <div>
          <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Detail
          </h2>
          <p className="mt-1 text-xl font-semibold text-slate-900 sm:text-2xl">
            {detailText}
          </p>
        </div>
      ) : null}

      {symbolFilter && symbolCurrentPrice ? (
        <div>
          <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Current Price
          </h2>
          <p className="mt-1 text-xl font-semibold text-slate-900 sm:text-2xl">
            {symbolCurrentPrice} {quoteSymbol}
          </p>
        </div>
      ) : null}

      <div>
        <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Portfolio Market Value
        </h2>
        <p className="mt-1 text-xl font-semibold text-slate-900 sm:text-2xl">
          {roundedMarketValue} {quoteSymbol}
        </p>
      </div>

      <div>
        <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          {tfLongName} change
        </h2>
        <p
          className={`mt-1 text-lg font-semibold sm:text-xl ${
            performanceAbs >= 0 ? "text-emerald-700" : "text-red-700"
          }`}
        >
          {performancePerc ? (
            <PerformanceValue value={performancePerc} />
          ) : null}{" "}
          (<PerformanceValue value={performanceAbs} symbol={quoteSymbol} />)
        </p>
      </div>
    </div>
  );
}
