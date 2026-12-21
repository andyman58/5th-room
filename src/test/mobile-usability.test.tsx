import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GardenStudio } from "@/components/GardenStudio";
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

describe("Garden photo upload and camera capture controls", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows Upload Photo without capture and Take Photo with environment capture before upload", () => {
    render(<GardenStudio />);

    const uploadInput = screen.getByLabelText("Upload Photo");
    const takePhotoInput = screen.getByLabelText("Take Photo");

    expect(uploadInput).toHaveAttribute("accept", "image/*");
    expect(uploadInput).not.toHaveAttribute("capture");

    expect(takePhotoInput).toHaveAttribute("accept", "image/*");
    expect(takePhotoInput).toHaveAttribute("capture", "environment");
  });

  it("keeps Change Photo and Take Photo visible after a photo is uploaded", async () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-garden-photo");

    render(<GardenStudio />);

    const file = new File(["fake-image"], "garden.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Upload Photo"), { target: { files: [file] } });

    expect(createObjectUrlSpy).toHaveBeenCalledWith(file);
    expect(await screen.findByAltText("Your uploaded garden")).toBeInTheDocument();

    const changePhotoInput = screen.getByLabelText("Change Photo");
    const takePhotoInput = screen.getByLabelText("Take Photo");

    expect(changePhotoInput).toHaveAttribute("accept", "image/*");
    expect(changePhotoInput).not.toHaveAttribute("capture");

    expect(takePhotoInput).toHaveAttribute("accept", "image/*");
    expect(takePhotoInput).toHaveAttribute("capture", "environment");
  });
});

describe("Saved designs local notice and download button", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the local storage helper note and a Download Image button on saved redesign cards", async () => {
    const studioStorage = await import("@/lib/studioStorage");
    vi.spyOn(studioStorage, "listSavedDesigns").mockResolvedValue([
      {
        id: "design-1",
        createdAt: Date.now(),
        style: "English Cottage",
        location: "Bristol, UK",
        originalImage: "data:image/jpeg;base64,orig",
        designImage: "data:image/jpeg;base64,design",
        width: 1024,
        height: 768,
      },
    ]);

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<GardenStudio />);

    expect(
      screen.getByText(
        "(Saved locally on this device — download your favorites to keep them permanently).",
      ),
    ).toBeInTheDocument();

    const downloadButton = await screen.findByRole("button", { name: "Download Image" });
    expect(downloadButton).toBeInTheDocument();

    fireEvent.click(downloadButton);
    await vi.waitFor(() => {
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });
  });
});

describe("Update Results button visual feedback", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows disabled Updating... state, then Results Updated for 2 seconds, then resets", () => {
    vi.useFakeTimers();
    render(<GardenStudio />);

    const button = screen.getByRole("button", { name: "Update Results" });
    expect(button).toBeEnabled();

    fireEvent.click(button);

    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveTextContent("Updating...");

    act(() => {
      vi.advanceTimersByTime(450);
    });

    expect(button).toHaveAttribute("aria-busy", "false");
    expect(button).toHaveTextContent("Results Updated");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(button).toHaveTextContent("Results Updated");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(button).toBeEnabled();
    expect(button).toHaveTextContent("Update Results");
  });
});

describe("High demand friendly message and Try Again button", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the friendly high-demand message and Try Again button when retries are exhausted", async () => {
    const gardenDesign = await import("@/lib/gardenDesign");
    const fluxClient = await import("@/lib/fluxClient");
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-garden-photo");
    vi.spyOn(gardenDesign, "resizeGardenPhoto").mockResolvedValue({
      blob: new Blob(["img"], { type: "image/jpeg" }),
      dataUrl: "data:image/jpeg;base64,orig",
      width: 1024,
      height: 768,
    });
    const genSpy = vi
      .spyOn(fluxClient, "generateGardenDesignInBrowser")
      .mockRejectedValue(new fluxClient.HighDemandError());

    render(<GardenStudio />);

    const file = new File(["fake-image"], "garden.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Upload Photo"), { target: { files: [file] } });
    fireEvent.change(screen.getByPlaceholderText("Enter your town or city, e.g. Bristol, UK"), {
      target: { value: "Bristol, UK" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Design My Garden" }));

    expect(
      await screen.findByText(
        "Our garden design studio is experiencing high demand right now. Please tap below to try again.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/queue is busy/i)).not.toBeInTheDocument();

    const retryButton = screen.getByRole("button", { name: "Try Again" });
    expect(retryButton).toBeInTheDocument();
    fireEvent.click(retryButton);

    await vi.waitFor(() => {
      expect(genSpy).toHaveBeenCalledTimes(2);
    });
  });

  it("shows a 10-second cooldown timer on the Generate button after a design finishes", async () => {
    const gardenDesign = await import("@/lib/gardenDesign");
    const fluxClient = await import("@/lib/fluxClient");
    const studioStorage = await import("@/lib/studioStorage");
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-garden-photo");
    vi.spyOn(gardenDesign, "resizeGardenPhoto").mockResolvedValue({
      blob: new Blob(["img"], { type: "image/jpeg" }),
      dataUrl: "data:image/jpeg;base64,orig",
      width: 1024,
      height: 768,
    });
    vi.spyOn(fluxClient, "generateGardenDesignInBrowser").mockResolvedValue({
      imageDataUrl: "data:image/jpeg;base64,result",
    });
    vi.spyOn(studioStorage, "saveGardenDesign").mockResolvedValue([]);
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = vi.fn();

    render(<GardenStudio />);

    const file = new File(["fake-image"], "garden.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Upload Photo"), { target: { files: [file] } });
    fireEvent.change(screen.getByPlaceholderText("Enter your town or city, e.g. Bristol, UK"), {
      target: { value: "Bristol, UK" },
    });

    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Design My Garden" }));
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });

      const cooldownButton = screen.getByRole("button", {
        name: "Ready for next design in 10s...",
      });
      expect(cooldownButton).toBeDisabled();

      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.getByRole("button", { name: "Ready for next design in 9s..." })).toBeDisabled();

      for (let i = 0; i < 9; i += 1) {
        act(() => {
          vi.advanceTimersByTime(1000);
        });
      }
      expect(screen.getByRole("button", { name: "Design My Garden" })).toBeEnabled();
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
      vi.useRealTimers();
    }
  });
});

describe("Reset / Start Over and clearing objects on new photo", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("clears previously placed garden objects automatically when a new garden photo is uploaded", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-garden-photo");
    const { container } = render(<GardenStudio />);

    const firstFile = new File(["garden-1"], "garden-1.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Upload Photo"), { target: { files: [firstFile] } });
    await screen.findByAltText("Garden editing workspace");
    expect(container.querySelectorAll(".garden-editor-object-img")).toHaveLength(0);

    fireEvent.click(screen.getByTitle("Add Tree"));
    expect(container.querySelectorAll(".garden-editor-object-img")).toHaveLength(1);

    const secondFile = new File(["garden-2"], "garden-2.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Change Photo"), { target: { files: [secondFile] } });
    expect(container.querySelectorAll(".garden-editor-object-img")).toHaveLength(0);
  });

  it("asks Are you sure before wiping photo, location, and placed objects", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-garden-photo");
    render(<GardenStudio />);

    const locationInput = screen.getByPlaceholderText("Enter your town or city, e.g. Bristol, UK");
    fireEvent.change(locationInput, { target: { value: "Bath, UK" } });

    const file = new File(["garden"], "garden.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Upload Photo"), { target: { files: [file] } });
    await screen.findByAltText("Your uploaded garden");

    fireEvent.click(screen.getByRole("button", { name: "Reset / Start Over" }));
    expect(screen.getByText("Are you sure?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Are you sure?")).not.toBeInTheDocument();
    expect(locationInput).toHaveValue("Bath, UK");
    expect(screen.getByAltText("Your uploaded garden")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reset / Start Over" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, Start Over" }));

    expect(locationInput).toHaveValue("");
    expect(screen.queryByAltText("Your uploaded garden")).not.toBeInTheDocument();
    expect(
      screen.getByText("Your session has been reset. Upload a garden photo to start fresh."),
    ).toBeInTheDocument();
    expect(window.localStorage.getItem("5th-room-garden-studio:presets:v1")).toContain(
      '"gardenObjects":[]',
    );
  });
});
