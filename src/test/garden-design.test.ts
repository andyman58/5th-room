import { describe, expect, it, vi } from "vitest";

import {
  GARDEN_STYLE_NAMES,
  MAX_DESIGN_DIMENSION,
  buildGardenPrompt,
  designSizeFor,
  isValidDesignSize,
} from "@/lib/gardenDesign";
import {
  FLUX_GUIDANCE_SCALE,
  HighDemandError,
  MAX_QUEUE_RETRIES,
  QUEUE_BUSY_MESSAGE,
  QUEUE_RETRY_DELAY_MS,
  getFluxConnectOptions,
  getHuggingFaceToken,
  isQueueOrRateLimitError,
  roundToMultipleOf16,
} from "@/lib/fluxClient";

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
  it("wraps style and custom prompt inside the strict structural-lock instruction at start and end", () => {
    const prompt = buildGardenPrompt("Mediterranean", "Bristol, UK");
    const expectedStart =
      "EDIT ONLY THE GROUND, LAWN, AND PLANTS OF THIS EXACT PHOTOGRAPH. Keep the exact house walls, windows, doors, roof, fences, camera angle, zoom level, and framing 100% identical to the input photo—do not zoom out, move walls, or add sky. Apply Mediterranean garden featuring terracotta planters with lavender and herbs, warm sandstone paving, golden gravel, rosemary, santolina, agapanthus, and compact Mediterranean shrubs only to the garden beds, lawn, and patio surfaces within the existing frame.";
    expect(prompt.startsWith(expectedStart)).toBe(true);
    expect(prompt).toContain("Bristol, UK");
    expect(
      prompt.endsWith(
        "EDIT ONLY THE GROUND, LAWN, AND PLANTS OF THIS EXACT PHOTOGRAPH—keep the exact house walls, windows, doors, roof, fences, camera angle, zoom level, and framing 100% identical to the input photo; do not zoom out, move walls, or add sky.",
      ),
    ).toBe(true);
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

  it("wraps custom prompts inside the strict structural-lock template", () => {
    const prompt = buildGardenPrompt("Modern Minimalist", "Leeds, UK", "with slate gravel edging");
    expect(
      prompt.startsWith("EDIT ONLY THE GROUND, LAWN, AND PLANTS OF THIS EXACT PHOTOGRAPH."),
    ).toBe(true);
    expect(prompt).toContain("(with slate gravel edging)");
    expect(prompt).toContain(
      "only to the garden beds, lawn, and patio surfaces within the existing frame.",
    );
    expect(prompt.endsWith("do not zoom out, move walls, or add sky.")).toBe(true);
  });

  it("locks FLUX.1-Kontext-dev guidance_scale to 1.4 and rounds dimensions to multiples of 16", () => {
    expect(FLUX_GUIDANCE_SCALE).toBe(1.4);
    expect(roundToMultipleOf16(1024)).toBe(1024);
    expect(roundToMultipleOf16(768)).toBe(768);
    expect(roundToMultipleOf16(600)).toBe(608);
    expect(roundToMultipleOf16(580)).toBe(576);
    expect(roundToMultipleOf16(10)).toBe(16);
    expect(roundToMultipleOf16(1200)).toBe(1024);
  });

  it("detects Hugging Face queue and rate-limit errors", () => {
    expect(isQueueOrRateLimitError(new Error("429 Too Many Requests"))).toBe(true);
    expect(isQueueOrRateLimitError(new Error("ZeroGPU queue is full"))).toBe(true);
    expect(isQueueOrRateLimitError(new Error("Network offline"))).toBe(false);
  });

  it("configures 2 silent retries with 6-second delay and friendly high-demand copy", () => {
    expect(MAX_QUEUE_RETRIES).toBe(2);
    expect(QUEUE_RETRY_DELAY_MS).toBe(6000);
    expect(QUEUE_BUSY_MESSAGE).toBe(
      "Our garden design studio is experiencing high demand right now. Please tap below to try again.",
    );
    expect(QUEUE_BUSY_MESSAGE.toLowerCase()).not.toContain("queue is busy");

    const error = new HighDemandError();
    expect(error.message).toBe(QUEUE_BUSY_MESSAGE);
    expect(isQueueOrRateLimitError(error)).toBe(true);
  });

  it("passes hf_token when configured and falls back cleanly to anonymous when unset or empty", () => {
    expect(getFluxConnectOptions(undefined)).toBeUndefined();
    expect(getFluxConnectOptions("")).toBeUndefined();
    expect(getFluxConnectOptions("   ")).toBeUndefined();
    expect(getFluxConnectOptions("  hf_test_token  ")).toEqual({ hf_token: "hf_test_token" });

    vi.stubEnv("VITE_HF_TOKEN", "");
    vi.stubEnv("HF_TOKEN", "");
    expect(getHuggingFaceToken()).toBeUndefined();

    vi.stubEnv("HF_TOKEN", "hf_server_example");
    expect(getHuggingFaceToken()).toBe("hf_server_example");

    vi.stubEnv("VITE_HF_TOKEN", "hf_vite_example");
    expect(getHuggingFaceToken()).toBe("hf_vite_example");

    vi.unstubAllEnvs();
  });
});
