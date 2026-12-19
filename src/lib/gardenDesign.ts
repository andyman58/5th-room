export const GARDEN_STYLE_NAMES = [
  "English Cottage",
  "Modern Minimalist",
  "Japanese Zen",
  "Mediterranean",
  "Wildlife Garden",
  "Low Maintenance",
] as const;

export type GardenStyleName = (typeof GARDEN_STYLE_NAMES)[number];

/** Maximum width or height (in pixels) sent to the free community GPU model. */
export const MAX_DESIGN_DIMENSION = 1024;
export const DESIGN_JPEG_QUALITY = 0.9;

export interface DesignSize {
  width: number;
  height: number;
}

export interface PreparedGardenPhoto {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

const STYLE_BRIEFS: Record<GardenStyleName, string> = {
  "English Cottage":
    "low curving borders overflowing with colourful perennials (roses, foxgloves, lavender, geraniums), compact flowering shrubs, terracotta pots, and natural stone or brick paving slabs",
  "Modern Minimalist":
    "crisp geometric large-format pale paving slabs, a neat rectangular lawn, clipped low boxwood balls, ornamental grasses, sleek low ground-level planters, and clean stone edging",
  "Japanese Zen":
    "raked pale gravel, low mossy mounds, ferns, compact sculpted evergreen shrubs, natural boulders, flat stepping stones, a low stone lantern, and ceramic ground planters",
  Mediterranean:
    "terracotta planters with lavender and herbs, warm sandstone paving, golden gravel, rosemary, santolina, agapanthus, and compact Mediterranean shrubs",
  "Wildlife Garden":
    "low wildflower meadow strips, pollinator-friendly perennials, compact native shrubs, a small ground-level bird bath, a neat log pile, bark-mulched beds, and mown grass edging",
  "Low Maintenance":
    "hard-wearing paving slabs and neat decorative gravel, low evergreen structural shrubs, ornamental grasses and ground cover in bark-mulched beds, and large ground-level planters",
};

/**
 * Computes proportional dimensions capped at 1024px on the longest edge so
 * uploads stay fast and within free ZeroGPU memory limits without cropping.
 */
export function designSizeFor(photoWidth: number, photoHeight: number): DesignSize {
  if (!(photoWidth > 0) || !(photoHeight > 0)) {
    return { width: MAX_DESIGN_DIMENSION, height: MAX_DESIGN_DIMENSION };
  }

  const longest = Math.max(photoWidth, photoHeight);
  if (longest <= MAX_DESIGN_DIMENSION) {
    return {
      width: Math.max(1, Math.round(photoWidth)),
      height: Math.max(1, Math.round(photoHeight)),
    };
  }

  const scale = MAX_DESIGN_DIMENSION / longest;
  return {
    width: Math.max(1, Math.round(photoWidth * scale)),
    height: Math.max(1, Math.round(photoHeight * scale)),
  };
}

export function isValidDesignSize(width: number, height: number): boolean {
  return (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width >= 1 &&
    height >= 1 &&
    width <= MAX_DESIGN_DIMENSION &&
    height <= MAX_DESIGN_DIMENSION
  );
}

export function cleanLocation(location: string): string {
  return location
    .replace(/[^\p{L}\p{N} ,.'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function buildGardenPrompt(
  style: GardenStyleName,
  location: string,
  customPrompt?: string,
): string {
  const safeLocation = cleanLocation(location);
  const styleAndCustomPrompt = customPrompt?.trim()
    ? `${style} garden featuring ${STYLE_BRIEFS[style]} (${customPrompt.trim()})`
    : `${style} garden featuring ${STYLE_BRIEFS[style]}`;
  const locationClause = safeLocation ? ` Use plants suited to ${safeLocation}.` : "";

  return `EDIT ONLY THE GROUND, LAWN, AND PLANTS OF THIS EXACT PHOTOGRAPH. Keep the exact house walls, windows, doors, roof, fences, camera angle, zoom level, and framing 100% identical to the input photo—do not zoom out, move walls, or add sky. Apply ${styleAndCustomPrompt} only to the garden beds, lawn, and patio surfaces within the existing frame.${locationClause} EDIT ONLY THE GROUND, LAWN, AND PLANTS OF THIS EXACT PHOTOGRAPH—keep the exact house walls, windows, doors, roof, fences, camera angle, zoom level, and framing 100% identical to the input photo; do not zoom out, move walls, or add sky.`;
}

/**
 * Resizes an uploaded image proportionally in the browser to <= 1024px
 * and encodes it as 0.9-quality JPEG via an HTML5 Canvas.
 */
export async function resizeGardenPhoto(source: string): Promise<PreparedGardenPhoto> {
  const image = await loadImage(source);
  const { width, height } = designSizeFor(image.naturalWidth, image.naturalHeight);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context is not available.");
  }

  context.drawImage(image, 0, 0, width, height);

  const dataUrl = canvas.toDataURL("image/jpeg", DESIGN_JPEG_QUALITY);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (created) => {
        if (created) resolve(created);
        else reject(new Error("Could not encode resized garden photograph."));
      },
      "image/jpeg",
      DESIGN_JPEG_QUALITY,
    );
  });

  return { blob, dataUrl, width, height };
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not decode photograph."));
    image.src = source;
  });
}
