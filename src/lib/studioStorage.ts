import { GARDEN_STYLE_NAMES, type GardenStyleName } from "./gardenDesign";
import type { PlacedGardenObject } from "./gardenLibrary";

const PRESETS_STORAGE_KEY = "5th-room-garden-studio:presets:v1";
const DB_NAME = "5th-room-garden-studio";
const DB_VERSION = 1;
const STORE_NAME = "designs";
const MAX_SAVED_DESIGNS = 12;

export interface StudioPresets {
  selectedStyle: GardenStyleName;
  location: string;
  gardenObjects: PlacedGardenObject[];
}

export interface SavedGardenDesign {
  id: string;
  createdAt: number;
  style: GardenStyleName;
  location: string;
  originalImage: string;
  designImage: string;
  width: number;
  height: number;
}

function isValidStyle(value: unknown): value is GardenStyleName {
  return typeof value === "string" && (GARDEN_STYLE_NAMES as readonly string[]).includes(value);
}

function isValidPlacedObject(value: unknown): value is PlacedGardenObject {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item["id"] === "string" &&
    typeof item["libraryId"] === "string" &&
    typeof item["name"] === "string" &&
    typeof item["x"] === "number" &&
    typeof item["y"] === "number" &&
    typeof item["size"] === "number" &&
    typeof item["rotation"] === "number" &&
    typeof item["image"] === "string"
  );
}

export function loadStudioPresets(): Partial<StudioPresets> {
  try {
    const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const presets: Partial<StudioPresets> = {};

    if (isValidStyle(parsed["selectedStyle"])) {
      presets.selectedStyle = parsed["selectedStyle"];
    }
    if (typeof parsed["location"] === "string") {
      presets.location = parsed["location"];
    }
    if (Array.isArray(parsed["gardenObjects"])) {
      presets.gardenObjects = parsed["gardenObjects"].filter(isValidPlacedObject);
    }

    return presets;
  } catch {
    return {};
  }
}

export function saveStudioPresets(presets: StudioPresets): void {
  try {
    window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota or private-mode errors cleanly.
  }
}

export function clearStudioPresets(): void {
  try {
    window.localStorage.removeItem(PRESETS_STORAGE_KEY);
  } catch {
    // Ignore storage errors cleanly.
  }
}

function openStudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Could not open local design history."));
  });
}

function readAllDesignsFromDb(db: IDBDatabase): Promise<SavedGardenDesign[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();
    request.onsuccess = () => {
      const items = (request.result as SavedGardenDesign[]) ?? [];
      items.sort((a, b) => b.createdAt - a.createdAt);
      resolve(items);
    };
    request.onerror = () => reject(request.error ?? new Error("Failed to read saved designs."));
  });
}

export async function listSavedDesigns(): Promise<SavedGardenDesign[]> {
  try {
    const db = await openStudioDb();
    try {
      return await readAllDesignsFromDb(db);
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function saveGardenDesign(
  entry: Omit<SavedGardenDesign, "id" | "createdAt"> & { id?: string; createdAt?: number },
): Promise<SavedGardenDesign[]> {
  const record: SavedGardenDesign = {
    id: entry.id ?? `design-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: entry.createdAt ?? Date.now(),
    style: entry.style,
    location: entry.location,
    originalImage: entry.originalImage,
    designImage: entry.designImage,
    width: entry.width,
    height: entry.height,
  };

  try {
    const db = await openStudioDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Failed to save design."));
      });

      const all = await readAllDesignsFromDb(db);
      if (all.length > MAX_SAVED_DESIGNS) {
        const stale = all.slice(MAX_SAVED_DESIGNS);
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, "readwrite");
          const store = tx.objectStore(STORE_NAME);
          for (const item of stale) {
            store.delete(item.id);
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error("Failed to trim old designs."));
        });
        return all.slice(0, MAX_SAVED_DESIGNS);
      }

      return all;
    } finally {
      db.close();
    }
  } catch {
    return [record];
  }
}

export async function deleteSavedDesign(id: string): Promise<SavedGardenDesign[]> {
  try {
    const db = await openStudioDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Failed to delete saved design."));
      });
      return await readAllDesignsFromDb(db);
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function clearSavedDesigns(): Promise<void> {
  try {
    const db = await openStudioDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Failed to clear saved designs."));
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore cleanly if IndexedDB is unavailable.
  }
}
