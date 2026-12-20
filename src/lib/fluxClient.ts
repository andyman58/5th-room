import { buildGardenPrompt, type GardenStyleName } from "./gardenDesign";

export const GRADIO_CLIENT_CDN_URL =
  "https://cdn.jsdelivr.net/npm/@gradio/client/dist/index.min.js";
export const FLUX_KONTEXT_SPACE = "black-forest-labs/FLUX.1-Kontext-dev";
export const FLUX_GUIDANCE_SCALE = 1.4;
export const MAX_QUEUE_RETRIES = 2;
export const QUEUE_RETRY_DELAY_MS = 6000;
export const QUEUE_BUSY_MESSAGE =
  "Our garden design studio is experiencing high demand right now. Please tap below to try again.";

export class HighDemandError extends Error {
  constructor(message = QUEUE_BUSY_MESSAGE) {
    super(message);
    this.name = "HighDemandError";
  }
}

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

interface GradioClientConnectOptions {
  hf_token?: string;
}

interface GradioClientModule {
  Client: {
    connect: (space: string, options?: GradioClientConnectOptions) => Promise<GradioClientInstance>;
  };
}

let cachedClientPromise: Promise<GradioClientInstance> | null = null;
let cachedClientToken: string | undefined;

export function getHuggingFaceToken(): string | undefined {
  const viteToken =
    typeof import.meta !== "undefined" && import.meta.env
      ? import.meta.env["VITE_HF_TOKEN"]
      : undefined;
  const nodeProcess = (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process;
  const serverToken = nodeProcess?.env?.["HF_TOKEN"];

  const raw =
    typeof viteToken === "string" && viteToken.trim()
      ? viteToken
      : typeof serverToken === "string" && serverToken.trim()
        ? serverToken
        : undefined;

  return raw?.trim() || undefined;
}

export function getFluxConnectOptions(token?: string): GradioClientConnectOptions | undefined {
  const trimmed = token?.trim();
  return trimmed ? { hf_token: trimmed } : undefined;
}

function isHuggingFaceUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host === "huggingface.co" || host.endsWith(".huggingface.co") || host.endsWith(".hf.space")
    );
  } catch {
    return false;
  }
}

async function getFluxClient(): Promise<GradioClientInstance> {
  const token = getHuggingFaceToken();

  if (!cachedClientPromise || cachedClientToken !== token) {
    cachedClientToken = token;
    const connectOptions = getFluxConnectOptions(token);

    cachedClientPromise = (async () => {
      const mod = (await import(/* @vite-ignore */ GRADIO_CLIENT_CDN_URL)) as GradioClientModule;
      if (!mod?.Client?.connect) {
        throw new Error("Could not initialize Gradio browser client.");
      }
      return connectOptions
        ? mod.Client.connect(FLUX_KONTEXT_SPACE, connectOptions)
        : mod.Client.connect(FLUX_KONTEXT_SPACE);
    })().catch((error) => {
      cachedClientPromise = null;
      cachedClientToken = undefined;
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
    const token = getHuggingFaceToken();
    const requestInit: RequestInit | undefined =
      token && isHuggingFaceUrl(url)
        ? { headers: { Authorization: `Bearer ${token}` } }
        : undefined;
    const response = requestInit ? await fetch(url, requestInit) : await fetch(url);
    if (response.ok) {
      const blob = await response.blob();
      return await blobToDataUrl(blob);
    }
  } catch {
    // Fallback below if cross-origin fetch is blocked.
  }

  return url;
}

function waitMs(durationMs: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, durationMs);
  });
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
    text.includes("full") ||
    text.includes("high demand")
  );
}

export function roundToMultipleOf16(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 1024;
  }
  return Math.max(16, Math.min(1024, Math.round(value / 16) * 16));
}

export async function generateGardenDesignInBrowser(input: {
  imageBlob: Blob;
  width: number;
  height: number;
  style: GardenStyleName;
  location: string;
  customPrompt?: string;
}): Promise<{ imageDataUrl: string }> {
  const prompt = buildGardenPrompt(input.style, input.location, input.customPrompt);
  const inputFile = new File([input.imageBlob], "garden.jpg", { type: "image/jpeg" });
  const width = roundToMultipleOf16(input.width);
  const height = roundToMultipleOf16(input.height);

  let imageUrl: string | null = null;

  for (let attempt = 0; attempt <= MAX_QUEUE_RETRIES; attempt += 1) {
    let shouldRetry = false;

    try {
      const client = await getFluxClient();
      const result = await client.predict("/infer", {
        input_image: inputFile,
        prompt,
        width,
        height,
        seed: 0,
        randomize_seed: true,
        guidance_scale: FLUX_GUIDANCE_SCALE,
        steps: 20,
      });

      imageUrl = extractImageUrl(result);
      if (imageUrl) {
        break;
      }
      shouldRetry = true;
    } catch (error) {
      if (isQueueOrRateLimitError(error)) {
        shouldRetry = true;
      } else {
        throw new Error(
          "Could not reach the free community GPU service. Please check your connection and try again.",
        );
      }
    }

    if (shouldRetry && attempt < MAX_QUEUE_RETRIES) {
      await waitMs(QUEUE_RETRY_DELAY_MS);
    }
  }

  if (!imageUrl) {
    throw new HighDemandError(QUEUE_BUSY_MESSAGE);
  }

  const imageDataUrl = await persistRemoteImageAsDataUrl(imageUrl);
  return { imageDataUrl };
}
