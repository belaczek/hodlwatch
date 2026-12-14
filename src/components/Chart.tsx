import type { ReactNode } from "react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TooltipValueType } from "recharts";
import { roundValue } from "@/lib/calcFloat";
import { stringToColour } from "@/lib/stringToColor";

export interface ChartSymbol {
  name: string;
  colour: string;
}

export type ChartDataPoint = Record<string, number | string>;

export interface ChartProps {
  chartData?: ChartDataPoint[] | null;
  baseSymbols?: ChartSymbol[];
  quoteSymbol: string;
}

const CHART_FALLBACK_COLOUR = "#2563eb";

export const formatYAxisValue =
  (quoteSymbol: string) =>
  (val: number | string | undefined): string => {
    const numericValue = typeof val === "number" ? val : Number(val);
    if (val !== undefined && val !== "" && Number.isFinite(numericValue)) {
      return `${roundValue(numericValue)} ${quoteSymbol}`;
    }
    return val === undefined ? "" : String(val);
  };

const formatTooltipValue = (quoteSymbol: string) =>
  function formatTooltipEntry(value: TooltipValueType | undefined) {
    if (value === undefined) {
      return <span />;
    }
    const displayValue = Array.isArray(value)
      ? value.join(" - ")
      : String(value);
    return (
      <span>
        {displayValue} {quoteSymbol}
      </span>
    );
  };

const tooltipSorter = () => 1;

const renderTooltipLabel = (label: unknown) => (
  <>
    <span className="text-[11px] text-slate-500 uppercase">
      portfolio market value
    </span>
    <br />
    <strong>{label as ReactNode}</strong>
    <br />
  </>
);

const tooltipContentStyle = {
  backgroundColor: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "0.5rem",
  boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
  fontSize: "12px",
};

/**
 * Static chart component
 */
export default function Chart({
  chartData,
  baseSymbols,
  quoteSymbol,
}: ChartProps) {
  const data = Array.isArray(chartData) ? chartData : [];

  const symbols: ChartSymbol[] =
    baseSymbols && baseSymbols.length > 0
      ? baseSymbols
      : data.length > 0
        ? Object.keys(data[0])
            .filter((key) => key !== "time")
            .map((name) => ({
              name,
              colour: stringToColour(name) || CHART_FALLBACK_COLOUR,
            }))
        : [];

  return (
    <div
      className="h-full w-full min-w-0"
      role="img"
      aria-label="Portfolio market value chart"
    >
      <ResponsiveContainer width="100%" aspect={2.5} debounce={1}>
        <AreaChart
          data={data}
          margin={{ top: 0, right: 0, left: 0, bottom: 0 }}
        >
          <XAxis
            dataKey="time"
            minTickGap={40}
            interval="preserveEnd"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: "#64748b" }}
          />
          <YAxis
            className="MainChart-yAxis"
            type="number"
            domain={["dataMin", "dataMax"]}
            interval="preserveEnd"
            tick={{ fontSize: 12, fill: "#64748b" }}
            mirror
            tickLine={false}
            tickCount={5}
            axisLine={false}
            tickFormatter={formatYAxisValue(quoteSymbol)}
            width={100}
          />
          <Tooltip
            isAnimationActive={false}
            itemSorter={tooltipSorter}
            labelFormatter={renderTooltipLabel}
            formatter={formatTooltipValue(quoteSymbol)}
            contentStyle={tooltipContentStyle}
          />
          {symbols.map(({ name, colour }) => (
            <Area
              key={name}
              isAnimationActive={false}
              type="linear"
              dataKey={name}
              stackId="1"
              stroke={colour}
              fill={colour}
              fillOpacity={0.65}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
