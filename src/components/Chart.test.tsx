import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Chart, { formatYAxisValue } from "@/components/Chart";

describe("Chart", () => {
  it("formats y-axis values with rounded value and quote symbol", () => {
    const format = formatYAxisValue("USD");
    expect(format(1234.567)).toBe("1234.57 USD");
    expect(format(0)).toBe("0 USD");
    expect(format(Number.POSITIVE_INFINITY)).toBe("Infinity");
    expect(format(undefined)).toBe("");
  });

  it("renders safely with undefined or empty data", () => {
    const { container, rerender } = render(
      <Chart chartData={undefined} quoteSymbol="USD" />,
    );
    expect(container).toBeTruthy();

    rerender(<Chart chartData={[]} quoteSymbol="USD" />);
    expect(container).toBeTruthy();
  });

  it("renders with stacked area data for multiple symbols", () => {
    const { container } = render(
      <Chart
        chartData={[
          { time: "10:00", BTC: 100, ETH: 50 },
          { time: "11:00", BTC: 120, ETH: 60 },
        ]}
        baseSymbols={[
          { name: "BTC", colour: "#ff0000" },
          { name: "ETH", colour: "#00ff00" },
        ]}
        quoteSymbol="USD"
      />,
    );

    expect(container.firstChild).not.toBeNull();
  });
});
