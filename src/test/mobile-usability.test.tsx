import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MobileOrientationBanner } from "@/components/MobileOrientationBanner";

function setViewport(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: width });
  Object.defineProperty(window, "innerHeight", {
    writable: true,
    configurable: true,
    value: height,
  });
}

describe("MobileOrientationBanner", () => {
  const originalWidth = window.innerWidth;
  const originalHeight = window.innerHeight;

  afterEach(() => {
    setViewport(originalWidth, originalHeight);
  });

  it("stays hidden on desktop viewports", () => {
    setViewport(1280, 800);
    render(<MobileOrientationBanner />);
    expect(
      screen.queryByText("Rotate phone sideways for a larger garden view"),
    ).not.toBeInTheDocument();
  });

  it("stays hidden on mobile landscape viewports", () => {
    setViewport(667, 375);
    render(<MobileOrientationBanner />);
    expect(
      screen.queryByText("Rotate phone sideways for a larger garden view"),
    ).not.toBeInTheDocument();
  });

  it("shows on mobile portrait and hides immediately when rotated to landscape", () => {
    setViewport(390, 844);
    render(<MobileOrientationBanner />);
    expect(screen.getByText("Rotate phone sideways for a larger garden view")).toBeInTheDocument();

    act(() => {
      setViewport(844, 390);
      window.dispatchEvent(new Event("resize"));
    });
    expect(
      screen.queryByText("Rotate phone sideways for a larger garden view"),
    ).not.toBeInTheDocument();
  });

  it("hides when the close button is clicked", () => {
    setViewport(390, 844);
    render(<MobileOrientationBanner />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss rotate phone tip" }));
    expect(
      screen.queryByText("Rotate phone sideways for a larger garden view"),
    ).not.toBeInTheDocument();
  });
});
