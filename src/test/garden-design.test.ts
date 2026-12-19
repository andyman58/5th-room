import { describe, expect, it } from "vitest";

import {
  GARDEN_STYLE_NAMES,
  MAX_DESIGN_DIMENSION,
  buildGardenPrompt,
  designSizeFor,
  isValidDesignSize,
} from "@/lib/gardenDesign";
import { FLUX_GUIDANCE_SCALE, isQueueOrRateLimitError } from "@/lib/fluxClient";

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
  it("uses the strict close-up framing and surface-only preservation template", () => {
    const prompt = buildGardenPrompt("Mediterranean", "Bristol, UK");
    expect(prompt).toContain(
      "Strictly keep the exact same close-up camera framing, zoom level, and crop as the original photo—do not zoom out, pull back, or add sky, roofs, or upper building structures.",
    );
    expect(prompt).toContain(
      "Keep the exact red-brick conservatory walls, white uPVC windows/doors, dark wooden fence, and concrete gravel board completely unchanged in their exact pixel positions.",
    );
    expect(prompt).toContain(
      "Only transform the ground surfaces (lawn, soil/bark beds, and patio slabs) into Mediterranean garden featuring terracotta planters with lavender and herbs, warm sandstone paving, golden gravel, rosemary, santolina, agapanthus, and compact Mediterranean shrubs, adding appropriately scaled plants, planters, and paving textures that fit naturally within the existing frame.",
    );
    expect(prompt).toContain("Bristol, UK");
  });

  it("avoids zoom-out wording across all style presets", () => {
    const bannedTerms = [
      /\bpergola\b/i,
      /\btree\b/i,
      /\btrees\b/i,
      /\bcourtyard\b/i,
      /\bbamboo\b/i,
      /\bcypress\b/i,
      /\bmaple\b/i,
    ];
    for (const style of GARDEN_STYLE_NAMES) {
      const prompt = buildGardenPrompt(style, "");
      for (const term of bannedTerms) {
        expect(prompt).not.toMatch(term);
      }
    }
  });

  it("wraps custom prompts inside the strict framing template", () => {
    const prompt = buildGardenPrompt("Modern Minimalist", "Leeds, UK", "with slate gravel edging");
    expect(prompt).toContain("(with slate gravel edging)");
    expect(prompt).toContain("Strictly keep the exact same close-up camera framing");
  });

  it("sets FLUX.1-Kontext-dev guidance_scale to 2.0", () => {
    expect(FLUX_GUIDANCE_SCALE).toBe(2.0);
  });

  it("detects Hugging Face queue and rate-limit errors", () => {
    expect(isQueueOrRateLimitError(new Error("429 Too Many Requests"))).toBe(true);
    expect(isQueueOrRateLimitError(new Error("ZeroGPU queue is full"))).toBe(true);
    expect(isQueueOrRateLimitError(new Error("Network offline"))).toBe(false);
  });
});
