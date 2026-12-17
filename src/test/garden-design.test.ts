import { describe, expect, it } from "vitest";

import {
  MAX_DESIGN_DIMENSION,
  buildGardenPrompt,
  designSizeFor,
  isValidDesignSize,
} from "@/lib/gardenDesign";
import { isQueueOrRateLimitError } from "@/lib/fluxClient";

describe("Browser-side 1024px image resizing", () => {
  it("scales a 4:3 phone photograph down to 1024px on the long edge", () => {
    expect(designSizeFor(4032, 3024)).toEqual({ width: 1024, height: 768 });
  });

  it("preserves portrait aspect ratio within 1024px", () => {
    expect(designSizeFor(3024, 4032)).toEqual({ width: 768, height: 1024 });
  });

  it("leaves images already under 1024px at their original size", () => {
    expect(designSizeFor(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("validates maximum 1024px bounds", () => {
    expect(isValidDesignSize(1024, 768)).toBe(true);
    expect(isValidDesignSize(1536, 1152)).toBe(false);
    expect(MAX_DESIGN_DIMENSION).toBe(1024);
  });
});

describe("Garden prompt & ZeroGPU queue handling", () => {
  it("builds a prompt preserving structures and targeting the selected style and location", () => {
    const prompt = buildGardenPrompt("English Cottage", "Bristol, UK");
    expect(prompt).toContain("English Cottage");
    expect(prompt).toContain("Bristol, UK");
    expect(prompt).toContain("camera angle");
  });

  it("detects Hugging Face queue and rate-limit errors", () => {
    expect(isQueueOrRateLimitError(new Error("429 Too Many Requests"))).toBe(true);
    expect(isQueueOrRateLimitError(new Error("ZeroGPU queue is full"))).toBe(true);
    expect(isQueueOrRateLimitError(new Error("Network offline"))).toBe(false);
  });
});
