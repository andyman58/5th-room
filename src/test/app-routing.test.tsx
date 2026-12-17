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
  });
});
