import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PortfolioStats from "@/components/PortfolioStats";
import { TF_1M } from "@/lib/constants";

describe("PortfolioStats", () => {
  it("renders detail, current price, rounded market value and positive change", () => {
    render(
      <PortfolioStats
        marketValue={123.456}
        quoteSymbol="USD"
        exchangeFilterName="Binance"
        symbolFilter="BTC"
        symbolCurrentPrice={20000}
        activeTimeFrame={TF_1M}
        portfolioPerformance={{ absolute: 500, relative: 2.5 }}
      />,
    );

    expect(screen.getByText("Detail")).toBeInTheDocument();
    expect(screen.getByText("Binance BTC")).toBeInTheDocument();
    expect(screen.getByText("Current Price")).toBeInTheDocument();
    expect(screen.getByText("20000 USD")).toBeInTheDocument();
    expect(screen.getByText("Portfolio Market Value")).toBeInTheDocument();
    expect(screen.getByText("123.46 USD")).toBeInTheDocument();
    expect(screen.getByText("30 days change")).toBeInTheDocument();
    expect(screen.getByText("+2.5 %")).toBeInTheDocument();
    expect(screen.getByText("+500 USD")).toBeInTheDocument();
    expect(screen.getByText("+2.5 %").parentElement).toHaveClass(
      "text-emerald-700",
    );
  });

  it("uses danger color and omits detail blocks when no filter is active", () => {
    render(
      <PortfolioStats
        marketValue={100}
        quoteSymbol="EUR"
        activeTimeFrame={TF_1M}
        portfolioPerformance={{ absolute: -10, relative: -1 }}
      />,
    );

    expect(screen.queryByText("Detail")).not.toBeInTheDocument();
    expect(screen.queryByText("Current Price")).not.toBeInTheDocument();
    expect(screen.getByText("100 EUR")).toBeInTheDocument();
    expect(screen.getByText("-1 %")).toBeInTheDocument();
    expect(screen.getByText("-1 %").parentElement).toHaveClass("text-red-700");
  });
});
