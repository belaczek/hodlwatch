import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import TimeFrames from "@/components/TimeFrames";
import { TF_1D, TF_1M, TF_1W, TF_6M } from "@/lib/constants";

describe("TimeFrames", () => {
  it("renders all timeframe labels and marks the active one", () => {
    render(<TimeFrames activeTf={TF_1D} onChange={vi.fn()} />);

    for (const label of ["1D", "1W", "1M", "6M", "1Y", "2Y"]) {
      expect(screen.getByRole("tab", { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole("tab", { name: "1D" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: "1W" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });

  it("calls onChange with the clicked timeframe id", async () => {
    const onChange = vi.fn();
    render(<TimeFrames activeTf={TF_1D} onChange={onChange} />);

    await userEvent.click(screen.getByRole("tab", { name: "1W" }));
    expect(onChange).toHaveBeenCalledWith(TF_1W);
  });
  it("supports roving tabindex and arrow/home/end keyboard navigation", async () => {
    const onChange = vi.fn();
    render(<TimeFrames activeTf={TF_1M} onChange={onChange} />);

    const activeTab = screen.getByRole("tab", { name: "1M" });
    expect(activeTab).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "1D" })).toHaveAttribute(
      "tabindex",
      "-1",
    );

    activeTab.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenCalledWith(TF_6M);

    onChange.mockClear();
    await userEvent.keyboard("{Home}");
    expect(onChange).toHaveBeenCalledWith(TF_1D);

    onChange.mockClear();
    await userEvent.keyboard("{End}");
    expect(onChange).toHaveBeenCalledWith("TF_2Y");
  });
});
