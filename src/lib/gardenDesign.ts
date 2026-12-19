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
    "Deep, generous mixed borders overflowing with colourful perennials (roses, foxgloves, delphiniums, lavender, geraniums), informal curving bed edges, a small tree or two, climbers softening boundaries, a weathered wooden bench and natural stone or brick paths.",
  "Modern Minimalist":
    "Crisp geometric layout, large-format pale paving, a neat rectangular lawn, restrained planting in blocks (clipped box or yew balls, ornamental grasses, a multi-stem specimen tree), raised rendered or corten planters and sleek contemporary seating.",
  "Japanese Zen":
    "Calm, balanced composition with a Japanese maple, cloud-pruned evergreens, bamboo, moss and ferns, raked gravel areas, natural boulders, stepping stones, a stone lantern and a simple wooden bench.",
  Mediterranean:
    "Warm gravel and terracotta-toned paving, an olive tree, lavender, rosemary, santolina and agapanthus, large terracotta pots, a slender cypress, and a relaxed dining or lounging area.",
  "Wildlife Garden":
    "Naturalistic planting with a wildflower meadow area, native shrubs and a small native tree, pollinator-friendly perennials, a small wildlife pond or bird bath, a log pile, bird boxes and mown grass paths.",
  "Low Maintenance":
    "Simple, tidy layout with hard-wearing paving and gravel, evergreen structural shrubs, ornamental grasses and ground cover in mulched beds, a small easy lawn or none, a few large planters and a comfortable seating area.",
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
  const selectedStyle = customPrompt?.trim()
    ? `${style} garden (${customPrompt.trim()})`
    : `${style} garden`;

  const parts = [
    `Edit only the garden area of this exact photograph to create a ${selectedStyle}.`,
    "Strictly preserve the exact house building, brickwork, windows, doors, roof, boundary fences, brick walls, sheds, and exact camera perspective without altering or moving any structures.",
    "Photorealistic UK architectural garden photography, natural daylight.",
    `Update only the garden planting, lawn, and hardscaping: ${STYLE_BRIEFS[style]}`,
  ];

  if (safeLocation) {
    parts.push(`Use plants suited to ${safeLocation}.`);
  }

  return parts.join(" ");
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
