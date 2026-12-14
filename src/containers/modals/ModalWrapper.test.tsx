import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import ModalWrapper from "@/containers/modals/ModalWrapper";

describe("ModalWrapper", () => {
  it("renders an accessible dialog, traps Tab focus and closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <ModalWrapper onClose={onClose} label="Test dialog">
        <button type="button">first</button>
        <button type="button">last</button>
      </ModalWrapper>,
    );

    const dialog = screen.getByRole("dialog", { name: "Test dialog" });
    expect(dialog).toHaveAttribute("aria-modal", "true");

    const closeButton = screen.getByRole("button", { name: "Close modal" });
    const last = screen.getByRole("button", { name: "last" });

    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(closeButton);

    closeButton.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
