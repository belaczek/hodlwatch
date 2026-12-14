"use client";

import { useCallback, useMemo } from "react";
import { format, isValid } from "date-fns";
import Chart from "@/components/Chart";
import type { ChartDataPoint, ChartSymbol } from "@/components/Chart";
import TimeFrames from "@/components/TimeFrames";
import type { TimeFrameId } from "@/lib/constants";
import { TF_1M, TIME_FRAMES } from "@/lib/constants";
import { stringToColour } from "@/lib/stringToColor";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  activeExchangeFilterIdSelector,
  activeSymbolFilterSelector,
  quoteSymbolSelector,
} from "@/store/modules/core";
import {
  activeTimeFrameSelector,
  changeTimeFrame,
} from "@/store/modules/priceData";
import { chartDataMarketValueSelector } from "@/store/selectors";

export interface ChartContainerProps {
  exchangeFilter?: string | null;
  symbolFilter?: string | null;
  activeTimeFrame?: TimeFrameId;
  className?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const toChartScalar = (value: unknown): number | string => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === "string") {
    return value;
  }
  return 0;
};

const formatChartTime = (value: unknown, dateFormat: string): string => {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "number" || typeof value === "string") {
    const date = new Date(value);
    if (isValid(date)) {
      return format(date, dateFormat);
    }
    return String(value);
  }
  return String(value);
};

/**
 * Container component which handles all data required for rendered chart component
 */
export default function ChartContainer({
  exchangeFilter,
  symbolFilter,
  activeTimeFrame,
  className = "",
}: ChartContainerProps) {
  const dispatch = useAppDispatch();

  const storeExchangeFilter = useAppSelector(activeExchangeFilterIdSelector);
  const storeSymbolFilter = useAppSelector(activeSymbolFilterSelector);
  const storeActiveTimeFrame = useAppSelector(activeTimeFrameSelector);
  const quoteSymbol = useAppSelector(quoteSymbolSelector);

  const exchangeId =
    exchangeFilter !== undefined
      ? exchangeFilter
      : (storeExchangeFilter ?? null);
  const symbol =
    symbolFilter !== undefined ? symbolFilter : (storeSymbolFilter ?? null);
  const activeTf: TimeFrameId =
    activeTimeFrame ?? storeActiveTimeFrame ?? TF_1M;

  const chartDataSelector = useMemo(
    () => chartDataMarketValueSelector({ exchangeId, symbol }),
    [exchangeId, symbol],
  );

  const rawChartData: unknown = useAppSelector(chartDataSelector);

  const { chartData, baseSymbols } = useMemo(() => {
    const rows = Array.isArray(rawChartData)
      ? rawChartData.filter(isRecord)
      : [];

    if (rows.length === 0) {
      return {
        chartData: [] as ChartDataPoint[],
        baseSymbols: [] as ChartSymbol[],
      };
    }

    const symbolNames: string[] = [];
    for (const row of rows) {
      for (const key of Object.keys(row)) {
        if (key !== "time" && !symbolNames.includes(key)) {
          symbolNames.push(key);
        }
      }
    }

    const symbols: ChartSymbol[] = symbolNames.map((name) => ({
      name,
      colour: stringToColour(name),
    }));

    const dateFormat =
      TIME_FRAMES[activeTf]?.chartDateFormat ??
      TIME_FRAMES[TF_1M].chartDateFormat;

    const formattedData: ChartDataPoint[] = rows.map((row) => {
      const point: ChartDataPoint = {
        time: formatChartTime(row.time, dateFormat),
      };
      for (const name of symbolNames) {
        point[name] = toChartScalar(row[name]);
      }
      return point;
    });

    return { chartData: formattedData, baseSymbols: symbols };
  }, [rawChartData, activeTf]);

  const handleTfChange = useCallback(
    (tf: TimeFrameId) => {
      void dispatch(changeTimeFrame(tf));
    },
    [dispatch],
  );

  return (
    <section className={`px-4 pt-6 sm:px-6 lg:px-8 ${className}`}>
      <div className="mx-auto max-w-7xl rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
        <div
          id="portfolio-chart-panel"
          role="tabpanel"
          aria-label="Portfolio market value chart"
        >
          <Chart
            chartData={chartData}
            baseSymbols={baseSymbols}
            quoteSymbol={quoteSymbol ?? ""}
          />
        </div>
        <div className="mt-4">
          <TimeFrames activeTf={activeTf} onChange={handleTfChange} />
        </div>
      </div>
    </section>
  );
}
