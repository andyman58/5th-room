import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { GardenStudio } from "@/components/GardenStudio";
import { gardenObjectLibrary } from "@/lib/gardenLibrary";

describe("5th Room GardenStudio static application", () => {
  it("renders the 5th Room header logo, styles, editor, and all 24 garden objects", async () => {
    render(<GardenStudio />);

    const logo = screen.getByRole("img", { name: /5th Room/i });
    expect(logo).toBeInTheDocument();
    expect(logo).toHaveAttribute("src", "./assets/aistudio/image_9bd17865_9c06b799.png");
    expect(screen.getByText("Garden Design Editor")).toBeInTheDocument();
    expect(await screen.findByText("Recent Designs")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Design My Garden" })).toBeInTheDocument();
    });
    expect(gardenObjectLibrary).toHaveLength(24);
    expect(gardenObjectLibrary.every((item) => item.image.startsWith("./garden-objects/"))).toBe(
      true,
    );

    expect(screen.getByText("© 5th Room Garden Design Studio")).toBeInTheDocument();
    const reportLink = screen.getByRole("link", { name: "Report an Issue" });
    expect(reportLink).toHaveAttribute(
      "href",
      "https://docs.google.com/forms/d/e/1FAIpQLSc1z4cBP0m-valVNtBDyU4k_Fee3FjCcgJoOq8AwlTzBJLEuA/viewform?usp=publish-editor",
    );
    expect(reportLink).toHaveAttribute("target", "_blank");
    expect(reportLink).toHaveAttribute("rel", "noopener noreferrer");

    const suiteNav = screen.getByRole("navigation", { name: "5th Room Suite" });
    expect(suiteNav).toBeInTheDocument();

    const designLink = screen.getByRole("link", { name: "Design" });
    expect(designLink).toHaveAttribute("href", "https://5th-room.pages.dev");
    expect(designLink).toHaveAttribute("aria-current", "page");

    expect(screen.getByRole("link", { name: "Calculator" })).toHaveAttribute(
      "href",
      "https://calculator.5th-room.workers.dev",
    );
    expect(screen.getByRole("link", { name: "Sun & Shade" })).toHaveAttribute(
      "href",
      "https://sun-shade.5th-room.workers.dev",
    );
    expect(screen.getByRole("link", { name: "Materials" })).toHaveAttribute(
      "href",
      "https://materials.5th-room.workers.dev",
    );
    expect(screen.getByRole("link", { name: "Plant Finder" })).toHaveAttribute(
      "href",
      "https://plant-finder.5th-room.workers.dev",
    );
    expect(screen.getByRole("link", { name: "Care Calendar" })).toHaveAttribute(
      "href",
      "https://care-calendar.5th-room.workers.dev",
    );
    expect(screen.getByRole("link", { name: "Plant Health" })).toHaveAttribute(
      "href",
      "https://plant-health.5th-room.workers.dev",
    );
  });
});
