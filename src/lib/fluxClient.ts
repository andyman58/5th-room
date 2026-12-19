import { buildGardenPrompt, type GardenStyleName } from "./gardenDesign";

export const GRADIO_CLIENT_CDN_URL =
  "https://cdn.jsdelivr.net/npm/@gradio/client/dist/index.min.js";
export const FLUX_KONTEXT_SPACE = "black-forest-labs/FLUX.1-Kontext-dev";
export const FLUX_GUIDANCE_SCALE = 2.0;
export const QUEUE_BUSY_MESSAGE = "Queue is busy, please try again in a moment";

interface GradioFileOutput {
  url?: unknown;
  path?: unknown;
}

interface GradioPredictResponse {
  data?: unknown[];
}

interface GradioClientInstance {
  predict: (endpoint: string, params: Record<string, unknown>) => Promise<GradioPredictResponse>;
}

interface GradioClientModule {
  Client: {
    connect: (space: string) => Promise<GradioClientInstance>;
  };
}

let cachedClientPromise: Promise<GradioClientInstance> | null = null;

async function getFluxClient(): Promise<GradioClientInstance> {
  if (!cachedClientPromise) {
    cachedClientPromise = (async () => {
      const mod = (await import(/* @vite-ignore */ GRADIO_CLIENT_CDN_URL)) as GradioClientModule;
      if (!mod?.Client?.connect) {
        throw new Error("Could not initialize Gradio browser client.");
      }
      return mod.Client.connect(FLUX_KONTEXT_SPACE);
    })().catch((error) => {
      cachedClientPromise = null;
      throw error;
    });
  }
  return cachedClientPromise;
}

function extractImageUrl(response: GradioPredictResponse): string | null {
  const first = response?.data?.[0];
  if (typeof first === "string" && first.length > 0) {
    return first;
  }
  if (first && typeof first === "object") {
    const fileOut = first as GradioFileOutput;
    if (typeof fileOut.url === "string" && fileOut.url.length > 0) {
      return fileOut.url;
    }
    if (typeof fileOut.path === "string" && fileOut.path.length > 0) {
      if (fileOut.path.startsWith("http") || fileOut.path.startsWith("data:")) {
        return fileOut.path;
      }
      return `https://black-forest-labs-flux-1-kontext-dev.hf.space/gradio_api/file=${fileOut.path.replace(/^\/+/, "")}`;
    }
  }
  return null;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Failed to read generated image data."));
    };
    reader.onerror = () => reject(new Error("Failed to convert generated image."));
    reader.readAsDataURL(blob);
  });
}

async function persistRemoteImageAsDataUrl(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;

  try {
    const response = await fetch(url);
    if (response.ok) {
      const blob = await response.blob();
      return await blobToDataUrl(blob);
    }
  } catch {
    // Fallback below if cross-origin fetch is blocked.
  }

  return url;
}

export function isQueueOrRateLimitError(error: unknown): boolean {
  const raw =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === "object" && error !== null
        ? JSON.stringify(error)
        : String(error ?? "");
  const text = raw.toLowerCase();

  return (
    text.includes("queue") ||
    text.includes("rate") ||
    text.includes("429") ||
    text.includes("503") ||
    text.includes("busy") ||
    text.includes("quota") ||
    text.includes("exceeded") ||
    text.includes("too many") ||
    text.includes("capacity") ||
    text.includes("zerogpu") ||
    text.includes("timeout") ||
    text.includes("full")
  );
}

export async function generateGardenDesignInBrowser(input: {
  imageBlob: Blob;
  style: GardenStyleName;
  location: string;
}): Promise<{ imageDataUrl: string }> {
  const prompt = buildGardenPrompt(input.style, input.location);
  const inputFile = new File([input.imageBlob], "garden.jpg", { type: "image/jpeg" });

  let result: GradioPredictResponse;
  try {
    const client = await getFluxClient();
    result = await client.predict("/infer", {
      input_image: inputFile,
      prompt,
      seed: 0,
      randomize_seed: true,
      guidance_scale: FLUX_GUIDANCE_SCALE,
      steps: 20,
    });
  } catch (error) {
    if (isQueueOrRateLimitError(error)) {
      throw new Error(QUEUE_BUSY_MESSAGE);
    }
    throw new Error(
      "Could not reach the free community GPU service. Please check your connection and try again.",
    );
  }

  const imageUrl = extractImageUrl(result);
  if (!imageUrl) {
    throw new Error(QUEUE_BUSY_MESSAGE);
  }

  const imageDataUrl = await persistRemoteImageAsDataUrl(imageUrl);
  return { imageDataUrl };
}
