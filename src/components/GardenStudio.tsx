import { useEffect, useMemo, useRef, useState } from "react";
import { MobileOrientationBanner } from "@/components/MobileOrientationBanner";
import { OfflineIndicator, PWAInstallButton } from "@/components/PWAInstallButton";
import {
  HighDemandError,
  QUEUE_BUSY_MESSAGE,
  generateGardenDesignInBrowser,
  isQueueOrRateLimitError,
} from "@/lib/fluxClient";
import { resizeGardenPhoto, type GardenStyleName } from "@/lib/gardenDesign";
import {
  defaultGardenObjects,
  gardenObjectCategories,
  gardenObjectLibrary,
  type PlacedGardenObject,
} from "@/lib/gardenLibrary";
import {
  clearSavedDesigns,
  clearStudioPresets,
  deleteSavedDesign,
  listSavedDesigns,
  loadStudioPresets,
  saveGardenDesign,
  saveStudioPresets,
  type SavedGardenDesign,
} from "@/lib/studioStorage";

const MISSING_IMAGE = "./garden-objects/missing.svg";

function handleImageError(event: React.SyntheticEvent<HTMLImageElement>) {
  if (event.currentTarget.src.endsWith("missing.svg")) return;
  event.currentTarget.src = MISSING_IMAGE;
}

interface AiDesign {
  image: string;
  width: number;
  height: number;
  style: GardenStyleName;
  location: string;
}

const designProgressSteps = [
  "Optimizing your photograph (max 1024px) for free community GPUs…",
  "Connecting to the free community GPU queue…",
  "Redesigning your garden borders and planting…",
  "Finishing touches — nearly ready…",
];

const gardenStyles: { name: GardenStyleName; icon: string; description: string }[] = [
  { name: "English Cottage", icon: "🌸", description: "Colourful, natural planting" },
  { name: "Modern Minimalist", icon: "🌿", description: "Clean lines and simplicity" },
  { name: "Japanese Zen", icon: "🎋", description: "Peaceful and balanced" },
  { name: "Mediterranean", icon: "☀️", description: "Warm, relaxed living" },
  { name: "Wildlife Garden", icon: "🦋", description: "Nature-friendly planting" },
  { name: "Low Maintenance", icon: "🌳", description: "Beautiful and practical" },
];

function formatSavedDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return "Saved";
  }
}

function buildDownloadFilename(_style: GardenStyleName): string {
  return "5th-room-garden-design.jpg";
}

async function triggerClientDownload(imageSource: string, filename: string): Promise<void> {
  let href = imageSource;
  let objectUrlToRevoke: string | null = null;

  try {
    const response = await fetch(imageSource);
    if (response.ok) {
      const blob = await response.blob();
      objectUrlToRevoke = URL.createObjectURL(blob);
      href = objectUrlToRevoke;
    }
  } catch {
    // Fall back to direct URL if fetch is blocked or unavailable.
  }

  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (objectUrlToRevoke) {
    window.setTimeout(() => URL.revokeObjectURL(objectUrlToRevoke!), 1500);
  }
}

export function GardenStudio() {
  const [selectedStyle, setSelectedStyle] = useState<GardenStyleName>("English Cottage");
  const [photo, setPhoto] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [location, setLocation] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  const [locationIsError, setLocationIsError] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gardenObjects, setGardenObjects] = useState<PlacedGardenObject[]>(defaultGardenObjects);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<PlacedGardenObject[][]>([]);
  const [dragStartObjects, setDragStartObjects] = useState<PlacedGardenObject[] | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [aiDesign, setAiDesign] = useState<AiDesign | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [designing, setDesigning] = useState(false);
  const [designProgress, setDesignProgress] = useState("");
  const [savedDesigns, setSavedDesigns] = useState<SavedGardenDesign[]>([]);
  const [presetsLoaded, setPresetsLoaded] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<"idle" | "updating" | "updated">("idle");
  const [showRetryButton, setShowRetryButton] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [confirmingReset, setConfirmingReset] = useState(false);

  const editorRef = useRef<HTMLElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const updateTimerRef = useRef<number | null>(null);
  const updateResetTimerRef = useRef<number | null>(null);

  const editorImage = aiDesign && !showOriginal ? aiDesign.image : photo;

  // Hydrate presets from localStorage and saved redesign history from IndexedDB on mount.
  useEffect(() => {
    const presets = loadStudioPresets();
    if (presets.selectedStyle) setSelectedStyle(presets.selectedStyle);
    if (typeof presets.location === "string") setLocation(presets.location);
    if (presets.gardenObjects) setGardenObjects(presets.gardenObjects);
    setPresetsLoaded(true);

    let active = true;
    void listSavedDesigns().then((items) => {
      if (active) setSavedDesigns(items);
    });

    return () => {
      active = false;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      if (updateTimerRef.current !== null) {
        window.clearTimeout(updateTimerRef.current);
      }
      if (updateResetTimerRef.current !== null) {
        window.clearTimeout(updateResetTimerRef.current);
      }
    };
  }, []);

  // Persist user presets locally whenever they change after initial hydration.
  useEffect(() => {
    if (!presetsLoaded) return;
    saveStudioPresets({
      selectedStyle,
      location,
      gardenObjects,
    });
  }, [presetsLoaded, selectedStyle, location, gardenObjects]);

  // Count down cooldown timer between back-to-back ZeroGPU design requests.
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldownSeconds((previous) => Math.max(0, previous - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  async function handleDesignMyGarden() {
    if (designing || cooldownSeconds > 0) return;
    if (!photo) {
      setMessageIsError(true);
      setMessage("Please upload a photograph of your garden first.");
      return;
    }
    if (!location.trim()) {
      setMessageIsError(true);
      setMessage("Please enter your garden location first.");
      return;
    }

    setDesigning(true);
    setMessage("");
    setMessageIsError(false);
    setShowRetryButton(false);

    let step = 0;
    setDesignProgress(designProgressSteps[0] ?? "");
    const timer = window.setInterval(() => {
      step = Math.min(step + 1, designProgressSteps.length - 1);
      setDesignProgress(designProgressSteps[step] ?? "");
    }, 9000);

    try {
      let prepared;
      try {
        prepared = await resizeGardenPhoto(photo);
      } catch {
        setMessageIsError(true);
        setMessage(
          "We could not read that photograph. Please try a different one (JPEG or PNG works best).",
        );
        return;
      }

      const cleanCity = location.trim();
      const result = await generateGardenDesignInBrowser({
        imageBlob: prepared.blob,
        width: prepared.width,
        height: prepared.height,
        style: selectedStyle,
        location: cleanCity,
      });

      setAiDesign({
        image: result.imageDataUrl,
        width: prepared.width,
        height: prepared.height,
        style: selectedStyle,
        location: cleanCity,
      });
      setShowOriginal(false);
      setUndoStack((previous) => [...previous, gardenObjects]);
      setGardenObjects([]);

      const updatedHistory = await saveGardenDesign({
        style: selectedStyle,
        location: cleanCity,
        originalImage: prepared.dataUrl,
        designImage: result.imageDataUrl,
        width: prepared.width,
        height: prepared.height,
      });
      setSavedDesigns(updatedHistory);

      setMessageIsError(false);
      setMessage(
        `Your ${selectedStyle} garden design is ready in the Garden Design Editor above and saved to this browser.`,
      );
      setCooldownSeconds(10);
      window.setTimeout(
        () => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
        50,
      );
    } catch (error) {
      setMessageIsError(true);
      if (error instanceof HighDemandError || isQueueOrRateLimitError(error)) {
        setMessage(QUEUE_BUSY_MESSAGE);
        setShowRetryButton(true);
      } else {
        setMessage(error instanceof Error && error.message ? error.message : QUEUE_BUSY_MESSAGE);
        setShowRetryButton(false);
      }
    } finally {
      window.clearInterval(timer);
      setDesignProgress("");
      setDesigning(false);
    }
  }

  const visibleLibraryItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return gardenObjectLibrary.filter((item) => {
      const matchesCategory = activeCategory === "All" || item.category === activeCategory;
      const matchesSearch = !term || item.name.toLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, search]);

  function pushUndo() {
    setUndoStack((previous) => [...previous, gardenObjects]);
  }

  function handleAddObject(libraryId: string) {
    const definition = gardenObjectLibrary.find((item) => item.libraryId === libraryId);
    if (!definition) return;

    pushUndo();

    const count = gardenObjects.filter((object) => object.libraryId === libraryId).length;
    const newObject: PlacedGardenObject = {
      id: `${libraryId}-${Date.now()}-${count}`,
      libraryId: definition.libraryId,
      name: definition.name,
      image: definition.image,
      x: 20 + ((count * 8) % 60),
      y: 20 + ((count * 11) % 60),
      size: definition.defaultSize,
      rotation: 0,
    };

    setGardenObjects((previous) => [...previous, newObject]);
  }

  function handleObjectPointerDown(event: React.PointerEvent<HTMLDivElement>, id: string) {
    event.preventDefault();
    setDragStartObjects(gardenObjects);
    setDraggingId(id);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleGardenPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!draggingId) return;

    const bounds = event.currentTarget.getBoundingClientRect();

    const x = Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100));

    const y = Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100));

    setGardenObjects((objects) =>
      objects.map((object) => (object.id === draggingId ? { ...object, x, y } : object)),
    );
  }

  function handleGardenPointerUp() {
    if (dragStartObjects) {
      setUndoStack((previous) => [...previous, dragStartObjects]);
      setDragStartObjects(null);
    }

    setDraggingId(null);
  }

  function handlePhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(file);
      objectUrlRef.current = nextUrl;
      setPhoto(nextUrl);
      setAiDesign(null);
      setShowOriginal(false);
      setGardenObjects([]);
      setUndoStack([]);
      setDraggingId(null);
      setDragStartObjects(null);
      setShowRetryButton(false);
      setMessageIsError(false);
      setMessage("Garden photograph uploaded successfully.");
    }
    event.target.value = "";
  }

  function handleStartOver() {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    clearStudioPresets();
    setPhoto(null);
    setSelectedStyle("English Cottage");
    setLocation("");
    setLocationMessage("");
    setLocationIsError(false);
    setGardenObjects([]);
    setUndoStack([]);
    setDraggingId(null);
    setDragStartObjects(null);
    setActiveCategory("All");
    setSearch("");
    setAiDesign(null);
    setShowOriginal(false);
    setShowRetryButton(false);
    setConfirmingReset(false);
    setMessageIsError(false);
    setMessage("Your session has been reset. Upload a garden photo to start fresh.");
  }

  function handleLoadSavedDesign(entry: SavedGardenDesign) {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setPhoto(entry.originalImage);
    setSelectedStyle(entry.style);
    setLocation(entry.location);
    setAiDesign({
      image: entry.designImage,
      width: entry.width,
      height: entry.height,
      style: entry.style,
      location: entry.location,
    });
    setShowOriginal(false);
    setMessageIsError(false);
    setMessage(`Loaded saved ${entry.style} design for ${entry.location}.`);
    editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleDeleteSavedDesign(id: string) {
    const updated = await deleteSavedDesign(id);
    setSavedDesigns(updated);
  }

  async function handleClearSavedDesigns() {
    await clearSavedDesigns();
    setSavedDesigns([]);
  }

  function handleUpdateResults() {
    if (updateStatus === "updating") return;

    if (updateTimerRef.current !== null) {
      window.clearTimeout(updateTimerRef.current);
      updateTimerRef.current = null;
    }
    if (updateResetTimerRef.current !== null) {
      window.clearTimeout(updateResetTimerRef.current);
      updateResetTimerRef.current = null;
    }

    setUpdateStatus("updating");
    saveStudioPresets({
      selectedStyle,
      location,
      gardenObjects,
    });
    setMessageIsError(false);
    setMessage("Your revised garden layout has been saved locally in this browser.");

    updateTimerRef.current = window.setTimeout(() => {
      updateTimerRef.current = null;
      setUpdateStatus("updated");

      updateResetTimerRef.current = window.setTimeout(() => {
        updateResetTimerRef.current = null;
        setUpdateStatus("idle");
      }, 2000);
    }, 450);
  }

  function handleLocation() {
    if (!("geolocation" in navigator)) {
      setLocationIsError(true);
      setLocationMessage(
        "Location is not supported by this device. Please type your town or city instead.",
      );
      return;
    }

    if (!window.isSecureContext) {
      setLocationIsError(true);
      setLocationMessage(
        "Browsers only allow location on secure connections. Please type your town or city instead.",
      );
      return;
    }

    setLocationIsError(false);
    setLocationMessage("Finding your location...");
    setLocating(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        setLocating(false);
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;

        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`,
          );

          if (!response.ok) {
            throw new Error("Location lookup failed");
          }

          const data = (await response.json()) as {
            address?: {
              city?: string;
              town?: string;
              village?: string;
              hamlet?: string;
              suburb?: string;
              municipality?: string;
              county?: string;
              state?: string;
              country?: string;
            };
          };
          const address = data.address;
          const town =
            address?.city ||
            address?.town ||
            address?.village ||
            address?.hamlet ||
            address?.suburb ||
            address?.municipality ||
            address?.county ||
            address?.state;

          if (!town) {
            throw new Error("Town name not found");
          }

          setLocation(`${town}${address?.country ? `, ${address.country}` : ""}`);
          setLocationMessage("Your location has been captured successfully.");
        } catch {
          setLocation(`${lat.toFixed(4)}, ${lon.toFixed(4)}`);
          setLocationMessage(
            "We could not name your town, so your coordinates have been saved. Feel free to type your town instead.",
          );
        }
      },
      (error) => {
        setLocating(false);
        setLocationIsError(true);

        if (error.code === error.PERMISSION_DENIED) {
          setLocationMessage(
            "Location permission was blocked. Allow location access for this page in your browser, or type your town below.",
          );
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setLocationMessage("Your location could not be determined. Please type your town below.");
        } else if (error.code === error.TIMEOUT) {
          setLocationMessage(
            "Finding your location took too long. Please try again, or type your town below.",
          );
        } else {
          setLocationMessage("Location unavailable. Please type your town below.");
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  return (
    <div className="garden-studio-frame">
      <MobileOrientationBanner />
      <div
        className="garden-studio"
        style={{
          minHeight: "100vh",
          background: "#f7f6ef",
          color: "#294331",
          fontFamily: "Arial, sans-serif",
        }}
      >
        <header
          style={{
            padding: "12px 24px 16px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 0,
            background: "#fff",
            borderBottom: "1px solid #e5e8dc",
            overflow: "hidden",
          }}
        >
          <img
            src="./assets/aistudio/image_9bd17865_9c06b799.png"
            alt="5th Room — Garden Design Studio"
            style={{
              height: "clamp(280px, 34vw, 360px)",
              width: "auto",
              maxWidth: "100%",
              display: "block",
              objectFit: "contain",
              marginTop: "clamp(-82px, -8vw, -64px)",
              marginBottom: "clamp(-84px, -8.5vw, -66px)",
            }}
          />
          <div
            style={{
              position: "relative",
              zIndex: 1,
              fontSize: "clamp(14px, 1.4vw, 17px)",
              letterSpacing: 0.4,
              color: "#4d5e4d",
              fontWeight: 500,
              lineHeight: 1.35,
            }}
          >
            Your garden. Your vision.
          </div>
          <nav aria-label="5th Room Suite" className="suite-switcher">
            <a
              href="https://5th-room.pages.dev"
              className="suite-pill suite-pill--active"
              aria-current="page"
            >
              Design
            </a>
            <a
              href="https://calculator.5th-room.workers.dev"
              className="suite-pill suite-pill--calculator"
            >
              Calculator
            </a>
            <a
              href="https://sun-shade.5th-room.workers.dev"
              className="suite-pill suite-pill--sun-shade"
            >
              Sun &amp; Shade
            </a>
            <a
              href="https://materials.5th-room.workers.dev"
              className="suite-pill suite-pill--materials"
            >
              Materials
            </a>
            <a
              href="https://plant-finder.5th-room.workers.dev"
              className="suite-pill suite-pill--plant-finder"
            >
              Plant Finder
            </a>
            <a
              href="https://care-calendar.5th-room.workers.dev"
              className="suite-pill suite-pill--care-calendar"
            >
              Care Calendar
            </a>
            <a
              href="https://plant-health.5th-room.workers.dev"
              className="suite-pill suite-pill--plant-health"
            >
              Plant Health
            </a>
          </nav>
          <PWAInstallButton />
        </header>

        <main className="garden-studio-main">
          <OfflineIndicator />
          <section
            className="garden-card-section"
            style={{
              background: "#fff",
              boxShadow: "0 5px 25px #29433110",
              marginBottom: 30,
            }}
          >
            {photo ? (
              <div style={{ textAlign: "center" }}>
                <h2 style={{ marginTop: 0, marginBottom: 16 }}>01. Show us your garden</h2>
                <img src={photo} alt="Your uploaded garden" className="garden-photo-preview-img" />
                <p style={{ color: "#54744e", fontWeight: 600, marginTop: 12 }}>
                  ✓ Your garden photograph is ready
                </p>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "center",
                    gap: 12,
                    marginTop: 12,
                  }}
                >
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      background: "#edf3e9",
                      color: "#294331",
                      border: "1px solid #cbd8c5",
                      padding: "12px 22px",
                      borderRadius: 25,
                      cursor: "pointer",
                      fontWeight: 600,
                    }}
                  >
                    Change Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhoto}
                      style={{ display: "none" }}
                    />
                  </label>

                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      background: "#14331f",
                      color: "#ffffff",
                      border: "1px solid #14331f",
                      padding: "12px 22px",
                      borderRadius: 25,
                      cursor: "pointer",
                      fontWeight: 600,
                    }}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                      <circle cx="12" cy="13" r="3" />
                    </svg>
                    Take Photo
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhoto}
                      style={{ display: "none" }}
                    />
                  </label>
                </div>
              </div>
            ) : (
              <div
                style={{
                  border: "2px dashed #a6b69a",
                  borderRadius: 14,
                  padding: 25,
                  textAlign: "center",
                  background: "#fafbf7",
                }}
              >
                <h2 style={{ marginTop: 0, marginBottom: 0 }}>01. Show us your garden</h2>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "center",
                    gap: 12,
                    marginTop: 20,
                  }}
                >
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      background: "#294331",
                      color: "#fff",
                      border: "1px solid #294331",
                      padding: "14px 22px",
                      borderRadius: 30,
                      cursor: "pointer",
                      fontWeight: 600,
                    }}
                  >
                    Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhoto}
                      style={{ display: "none" }}
                    />
                  </label>

                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      background: "#edf3e9",
                      color: "#14331f",
                      border: "1px solid #b9c9b4",
                      padding: "14px 22px",
                      borderRadius: 30,
                      cursor: "pointer",
                      fontWeight: 600,
                    }}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                      <circle cx="12" cy="13" r="3" />
                    </svg>
                    Take Photo
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhoto}
                      style={{ display: "none" }}
                    />
                  </label>
                </div>
              </div>
            )}
          </section>

          <section
            style={{
              background: "#fff",
              borderRadius: 18,
              padding: 28,
              boxShadow: "0 5px 25px #29433110",
              marginBottom: 30,
            }}
          >
            <h2 style={{ marginTop: 0 }}>02. Choose your garden style</h2>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
                gap: 12,
              }}
            >
              {gardenStyles.map((style) => (
                <button
                  key={style.name}
                  type="button"
                  onClick={() => setSelectedStyle(style.name)}
                  style={{
                    padding: 18,
                    borderRadius: 12,
                    border:
                      selectedStyle === style.name ? "2px solid #54744e" : "1px solid #e1e6dc",
                    background: selectedStyle === style.name ? "#edf3e9" : "#fff",
                    color: "#294331",
                    cursor: "pointer",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontSize: 30 }}>{style.icon}</div>
                  <strong style={{ display: "block", margin: "9px 0" }}>{style.name}</strong>
                  <small>{style.description}</small>
                </button>
              ))}
            </div>
          </section>

          <section
            style={{
              background: "#ffffff",
              padding: 28,
              borderRadius: 18,
              marginBottom: 30,
              textAlign: "center",
              boxShadow: "0 4px 18px rgba(0,0,0,0.04)",
            }}
          >
            <h2>03. Where is your garden?</h2>
            <p style={{ color: "#778477" }}>
              Enter your location to help us recommend suitable plants.
            </p>

            <input
              type="text"
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                setLocationMessage("");
                setLocationIsError(false);
              }}
              placeholder="Enter your town or city, e.g. Bristol, UK"
              style={{
                width: "90%",
                maxWidth: 420,
                padding: 14,
                borderRadius: 10,
                border: "1px solid #cbd8c5",
                fontSize: 15,
                marginBottom: 15,
              }}
            />

            <div>
              <button
                type="button"
                onClick={handleLocation}
                disabled={locating}
                style={{
                  background: "#294331",
                  color: "#ffffff",
                  padding: "13px 22px",
                  border: 0,
                  borderRadius: 30,
                  cursor: locating ? "wait" : "pointer",
                  fontWeight: 600,
                  opacity: locating ? 0.7 : 1,
                }}
              >
                {locating ? "📍 Finding your location..." : "📍 Use my current location"}
              </button>
            </div>

            {locationMessage && (
              <p
                role="status"
                style={{ marginTop: 12, color: locationIsError ? "#a94442" : "#54744e" }}
              >
                {locationMessage}
              </p>
            )}
          </section>

          <section
            ref={editorRef}
            className="garden-card-section"
            style={{
              background: "#ffffff",
              marginBottom: 30,
              boxShadow: "0 5px 25px #29433110",
            }}
          >
            <h2 style={{ marginTop: 0 }}>Garden Design Editor</h2>
            <p style={{ color: "#778477" }}>
              Move the garden objects around your photograph to experiment with different layouts.
            </p>

            {aiDesign && (
              <div style={{ textAlign: "center", margin: "18px 0 0" }}>
                <p style={{ color: "#54744e", fontWeight: 600, margin: "0 0 10px" }}>
                  ✓ AI design: {aiDesign.style} · {aiDesign.location}
                </p>
                <div
                  role="group"
                  aria-label="Compare original and AI design"
                  style={{
                    display: "inline-flex",
                    flexWrap: "wrap",
                    justifyContent: "center",
                    gap: 8,
                  }}
                >
                  {[
                    { label: "Original photograph", original: true },
                    { label: "AI design", original: false },
                  ].map((option) => (
                    <button
                      key={option.label}
                      type="button"
                      aria-pressed={showOriginal === option.original}
                      onClick={() => setShowOriginal(option.original)}
                      style={{
                        background: showOriginal === option.original ? "#294331" : "#edf3e9",
                        color: showOriginal === option.original ? "#ffffff" : "#294331",
                        border: "1px solid #9aaf9a",
                        borderRadius: 20,
                        padding: "8px 16px",
                        cursor: "pointer",
                        fontWeight: 600,
                        fontSize: 14,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {option.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      void triggerClientDownload(
                        aiDesign.image,
                        buildDownloadFilename(aiDesign.style),
                      )
                    }
                    style={{
                      background: "#557d45",
                      color: "#ffffff",
                      border: "1px solid #557d45",
                      borderRadius: 20,
                      padding: "8px 16px",
                      fontWeight: 600,
                      fontSize: 14,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    ⬇ Download AI design
                  </button>
                </div>
              </div>
            )}

            {!photo || !editorImage ? (
              <p style={{ marginTop: 14 }}>
                Please upload a garden photograph above to use the editor.
              </p>
            ) : (
              <div
                className="garden-editor-workspace"
                onPointerMove={handleGardenPointerMove}
                onPointerUp={handleGardenPointerUp}
                onPointerCancel={handleGardenPointerUp}
              >
                <img
                  src={editorImage}
                  alt={
                    aiDesign && !showOriginal ? "Your AI garden design" : "Garden editing workspace"
                  }
                  draggable={false}
                  className="garden-editor-image"
                />

                {gardenObjects.map((object) => (
                  <div
                    key={object.id}
                    onPointerDown={(event) => handleObjectPointerDown(event, object.id)}
                    style={{
                      position: "absolute",
                      left: `${object.x}%`,
                      top: `${object.y}%`,
                      transform: `translate(-50%, -50%) rotate(${object.rotation}deg)`,
                      fontSize: object.size,
                      cursor: "grab",
                      touchAction: "none",
                      background: "rgba(255,255,255,0.85)",
                      borderRadius: 12,
                      padding: 5,
                      border:
                        draggingId === object.id ? "2px solid #54744e" : "2px solid transparent",
                    }}
                  >
                    <img
                      src={object.image}
                      alt={object.name}
                      draggable={false}
                      onError={handleImageError}
                      className="garden-editor-object-img"
                      style={{
                        width: object.size,
                        height: object.size,
                        objectFit: "contain",
                        pointerEvents: "none",
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            <div
              style={{
                marginTop: 24,
                paddingTop: 20,
                borderTop: "1px solid #e5e8dc",
                textAlign: "left",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  marginBottom: 12,
                }}
              >
                <div>
                  <h3 style={{ color: "#294331", fontSize: 18, margin: "0 0 4px" }}>
                    Recent Designs
                  </h3>
                  <p style={{ color: "#778477", fontSize: 13 }}>
                    {savedDesigns.length === 0
                      ? "Your generated garden redesigns are saved automatically in this browser."
                      : `${savedDesigns.length} design${savedDesigns.length === 1 ? "" : "s"} saved locally in your browser`}{" "}
                    <span>
                      (Saved locally on this device — download your favorites to keep them
                      permanently).
                    </span>
                  </p>
                </div>

                {savedDesigns.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearSavedDesigns()}
                    style={{
                      background: "transparent",
                      color: "#687568",
                      border: "1px solid #cbd8c5",
                      borderRadius: 8,
                      padding: "6px 12px",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Clear history
                  </button>
                )}
              </div>

              {savedDesigns.length > 0 && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(215px, 1fr))",
                    gap: 12,
                  }}
                >
                  {savedDesigns.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        border: "1px solid #e1e6dc",
                        borderRadius: 12,
                        padding: 10,
                        background: "#fafbf7",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <img
                        src={item.designImage}
                        alt={`${item.style} redesign for ${item.location}`}
                        referrerPolicy="no-referrer"
                        style={{
                          width: "100%",
                          height: 128,
                          objectFit: "cover",
                          borderRadius: 8,
                          background: "#edf3e9",
                        }}
                      />
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14, color: "#294331" }}>
                          {item.style}
                        </div>
                        <div style={{ fontSize: 12, color: "#687568", marginTop: 2 }}>
                          {item.location} · {formatSavedDate(item.createdAt)}
                        </div>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                          marginTop: "auto",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void triggerClientDownload(
                              item.designImage,
                              buildDownloadFilename(item.style),
                            )
                          }
                          style={{
                            width: "100%",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 6,
                            background: "#14331f",
                            color: "#ffffff",
                            border: "1px solid #14331f",
                            borderRadius: 8,
                            padding: "9px 12px",
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: "pointer",
                            whiteSpace: "nowrap",
                          }}
                        >
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                          </svg>
                          Download Image
                        </button>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            type="button"
                            onClick={() => handleLoadSavedDesign(item)}
                            style={{
                              flex: 1,
                              background: "#edf3e9",
                              color: "#294331",
                              border: "1px solid #cbd8c5",
                              borderRadius: 6,
                              padding: "7px 10px",
                              fontSize: 13,
                              fontWeight: 600,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                            }}
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSavedDesign(item.id)}
                            aria-label={`Delete ${item.style} design`}
                            style={{
                              background: "transparent",
                              color: "#a94442",
                              border: "1px solid #e1e6dc",
                              borderRadius: 6,
                              padding: "7px 10px",
                              fontSize: 13,
                              fontWeight: 600,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ textAlign: "center", marginTop: 20 }}>
              <button
                type="button"
                onClick={() => {
                  const previous = undoStack[undoStack.length - 1];
                  if (!previous) return;
                  setGardenObjects(previous);
                  setUndoStack((stack) => stack.slice(0, -1));
                }}
                disabled={undoStack.length === 0}
                style={{
                  backgroundColor: undoStack.length > 0 ? "#294331" : "#cccccc",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: 10,
                  padding: "10px 22px",
                  cursor: undoStack.length > 0 ? "pointer" : "not-allowed",
                  fontWeight: 600,
                }}
              >
                ↶ Undo Last Move
              </button>
            </div>

            <div style={{ marginTop: 20, marginBottom: 20, textAlign: "left" }}>
              <h3 style={{ color: "#294331", fontSize: 18 }}>Garden Object Library</h3>

              <p style={{ color: "#555", fontSize: 13 }}>
                Browse the library and select an object to add it to your garden.
              </p>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: 10,
                  margin: "14px 0",
                }}
              >
                {["All", ...gardenObjectCategories].map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setActiveCategory(category)}
                    style={{
                      background: activeCategory === category ? "#294331" : "#edf3e9",
                      color: activeCategory === category ? "#ffffff" : "#294331",
                      border: "1px solid #9aaf9a",
                      borderRadius: 20,
                      padding: "8px 16px",
                      cursor: "pointer",
                      fontWeight: 600,
                      fontSize: 14,
                    }}
                  >
                    {category}
                  </button>
                ))}

                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search objects..."
                  style={{
                    flex: "1 1 160px",
                    minWidth: 160,
                    padding: "8px 14px",
                    borderRadius: 20,
                    border: "1px solid #cbd8c5",
                    fontSize: 14,
                  }}
                />
              </div>

              {visibleLibraryItems.length === 0 ? (
                <p style={{ color: "#778477", padding: "12px 0" }}>
                  No garden objects match your search.
                </p>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  {visibleLibraryItems.map((item) => (
                    <button
                      key={item.libraryId}
                      type="button"
                      onClick={() => handleAddObject(item.libraryId)}
                      title={`Add ${item.name}`}
                      style={{
                        backgroundColor: "#e5eee5",
                        color: "#294331",
                        border: "1px solid #9aaf9a",
                        borderRadius: 8,
                        padding: "10px 14px",
                        cursor: "pointer",
                        fontWeight: 600,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 6,
                        minWidth: 95,
                      }}
                    >
                      <img
                        src={item.image}
                        alt={item.name}
                        onError={handleImageError}
                        style={{ width: 65, height: 65, objectFit: "contain" }}
                      />
                      <span>{item.name}</span>
                      <small style={{ color: "#778477", fontWeight: 400 }}>{item.category}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ marginTop: 20, marginBottom: 20, textAlign: "left" }}>
              <h3 style={{ color: "#294331", fontSize: 16 }}>Resize and Rotate Garden Objects</h3>
              <p style={{ color: "#555", fontSize: 13, margin: "6px 0 14px" }}>
                Each object on your photograph has its own size and rotation sliders below.
              </p>

              {gardenObjects.length === 0 ? (
                <p style={{ color: "#778477", fontSize: 14 }}>
                  Your garden is empty. Add objects from the Garden Object Library above.
                </p>
              ) : (
                gardenObjects.map((object) => (
                  <div
                    key={object.id}
                    style={{
                      border: "1px solid #e1e6dc",
                      borderRadius: 10,
                      padding: 12,
                      marginBottom: 12,
                      background: "#fafbf7",
                      display: "flex",
                      gap: 12,
                      alignItems: "flex-start",
                    }}
                  >
                    <img
                      src={object.image}
                      alt={object.name}
                      onError={handleImageError}
                      style={{ width: 48, height: 48, objectFit: "contain", flexShrink: 0 }}
                    />
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginBottom: 6,
                          gap: 8,
                        }}
                      >
                        <strong style={{ fontSize: 14 }}>{object.name}</strong>
                        <button
                          type="button"
                          onClick={() => {
                            setUndoStack((previous) => [...previous, gardenObjects]);
                            setGardenObjects((objects) =>
                              objects.filter((item) => item.id !== object.id),
                            );
                          }}
                          style={{
                            backgroundColor: "#a94442",
                            color: "#ffffff",
                            border: "none",
                            borderRadius: 6,
                            padding: "5px 10px",
                            cursor: "pointer",
                            fontSize: 13,
                          }}
                        >
                          Remove
                        </button>
                      </div>

                      <label style={{ display: "block", fontSize: 13, color: "#555" }}>
                        Size: {object.size}
                      </label>
                      <input
                        type="range"
                        min="20"
                        max="120"
                        value={object.size}
                        aria-label={`Size of ${object.name}`}
                        onChange={(event) => {
                          const newSize = Number(event.target.value);
                          setGardenObjects((objects) =>
                            objects.map((item) =>
                              item.id === object.id ? { ...item, size: newSize } : item,
                            ),
                          );
                        }}
                        className="garden-range-slider"
                      />

                      <label
                        style={{ display: "block", marginTop: 6, fontSize: 13, color: "#555" }}
                      >
                        Rotation: {object.rotation}°
                      </label>
                      <input
                        type="range"
                        min="-180"
                        max="180"
                        step="5"
                        value={object.rotation}
                        aria-label={`Rotation of ${object.name}`}
                        onChange={(event) => {
                          const newRotation = Number(event.target.value);
                          setGardenObjects((objects) =>
                            objects.map((item) =>
                              item.id === object.id ? { ...item, rotation: newRotation } : item,
                            ),
                          );
                        }}
                        className="garden-range-slider"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div style={{ textAlign: "center", marginTop: 15 }}>
              <button
                type="button"
                onClick={() => {
                  setUndoStack((previous) => [...previous, gardenObjects]);
                  setGardenObjects(defaultGardenObjects);
                  setDraggingId(null);
                  setDragStartObjects(null);
                }}
                style={{
                  backgroundColor: "#294331",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: 10,
                  padding: "10px 22px",
                  cursor: "pointer",
                  fontWeight: 600,
                }}
              >
                ↺ Reset Garden Layout
              </button>
            </div>

            <div style={{ textAlign: "center", color: "#778477" }}>
              <div style={{ textAlign: "center", marginTop: 20 }}>
                <button
                  type="button"
                  className="garden-update-results-btn"
                  disabled={updateStatus === "updating"}
                  aria-busy={updateStatus === "updating"}
                  aria-live="polite"
                  onClick={handleUpdateResults}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    minWidth: 215,
                    minHeight: 50,
                    whiteSpace: "nowrap",
                    backgroundColor:
                      updateStatus === "updated"
                        ? "#14331f"
                        : updateStatus === "updating"
                          ? "#476b39"
                          : "#557d45",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: 10,
                    padding: "13px 26px",
                    cursor: updateStatus === "updating" ? "wait" : "pointer",
                    fontWeight: 700,
                    fontSize: 16,
                    opacity: updateStatus === "updating" ? 0.9 : 1,
                    boxShadow:
                      updateStatus === "updated" ? "0 0 0 3px rgba(85, 125, 69, 0.28)" : "none",
                  }}
                >
                  {updateStatus === "updating" ? (
                    <>
                      <svg
                        className="garden-update-spinner"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="12" r="9" opacity="0.28" />
                        <path d="M21 12a9 9 0 0 0-9-9" />
                      </svg>
                      Updating...
                    </>
                  ) : updateStatus === "updated" ? (
                    <>
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      Results Updated
                    </>
                  ) : (
                    "Update Results"
                  )}
                </button>
              </div>
              Drag the objects to your preferred positions.
            </div>
          </section>

          <section
            style={{
              backgroundColor: "#294331",
              color: "#fff",
              padding: 30,
              marginTop: 30,
              borderRadius: 18,
              textAlign: "center",
              position: "relative",
              zIndex: 1,
            }}
          >
            <h2 style={{ color: "#ffffff" }}>04. Create your dream garden</h2>
            <p style={{ color: "#e1eadc", marginBottom: 5 }}>Your selected style:</p>
            <p style={{ color: "#e1eadc", marginTop: 0, fontWeight: 700 }}>{selectedStyle}</p>
            <button
              type="button"
              onClick={() => void handleDesignMyGarden()}
              disabled={designing || cooldownSeconds > 0}
              style={{
                background: "#d8e5c9",
                color: "#294331",
                padding: "16px 32px",
                border: 0,
                borderRadius: 30,
                fontSize: 16,
                fontWeight: 700,
                cursor: designing ? "wait" : cooldownSeconds > 0 ? "not-allowed" : "pointer",
                opacity: designing || cooldownSeconds > 0 ? 0.75 : 1,
              }}
            >
              {designing
                ? "Designing your garden…"
                : cooldownSeconds > 0
                  ? `Ready for next design in ${cooldownSeconds}s...`
                  : "Design My Garden"}
            </button>
            <div style={{ marginTop: 14 }}>
              {!confirmingReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmingReset(true)}
                  disabled={designing}
                  style={{
                    background: "transparent",
                    color: "#e1eadc",
                    border: "1px solid rgba(216, 229, 201, 0.55)",
                    borderRadius: 30,
                    padding: "10px 22px",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: designing ? "not-allowed" : "pointer",
                    opacity: designing ? 0.55 : 1,
                  }}
                >
                  Reset / Start Over
                </button>
              ) : (
                <div
                  role="group"
                  aria-label="Confirm reset"
                  style={{
                    display: "inline-flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 10,
                    padding: "10px 16px",
                    borderRadius: 14,
                    background: "rgba(255, 255, 255, 0.12)",
                    border: "1px solid rgba(216, 229, 201, 0.45)",
                    color: "#f7f6ef",
                    fontSize: 14,
                  }}
                >
                  <span style={{ fontWeight: 600 }}>Are you sure?</span>
                  <button
                    type="button"
                    onClick={handleStartOver}
                    style={{
                      background: "#b91c1c",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: 20,
                      padding: "7px 16px",
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Yes, Start Over
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    style={{
                      background: "#edf3e9",
                      color: "#14331f",
                      border: "none",
                      borderRadius: 20,
                      padding: "7px 16px",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
            {designing && (
              <div
                role="status"
                style={{
                  marginTop: 18,
                  padding: "12px 16px",
                  borderRadius: 12,
                  background: "rgba(255, 255, 255, 0.1)",
                  color: "#f7f6ef",
                  maxWidth: 520,
                  marginInline: "auto",
                }}
              >
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    fontWeight: 600,
                  }}
                >
                  <svg
                    className="garden-update-spinner"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="9" opacity="0.28" />
                    <path d="M21 12a9 9 0 0 0-9-9" />
                  </svg>
                  <span>{designProgress}</span>
                </div>
                <div style={{ fontSize: 13, color: "#d8e5c9", marginTop: 4 }}>
                  Generation takes 15–45 seconds on free community GPUs. Please keep this page open.
                </div>
              </div>
            )}
            {message && (
              <div
                role={messageIsError ? "alert" : "status"}
                style={{
                  marginTop: 18,
                  padding: messageIsError ? "14px 18px" : undefined,
                  borderRadius: messageIsError ? 12 : undefined,
                  background: messageIsError ? "#f4f7f1" : undefined,
                  color: messageIsError ? "#14331f" : "#e1eadc",
                  fontWeight: messageIsError ? 600 : 400,
                  maxWidth: 520,
                  marginInline: "auto",
                  border: messageIsError ? "1px solid #cbd8c5" : undefined,
                }}
              >
                <p style={{ margin: 0 }}>{message}</p>
                {showRetryButton && !designing && (
                  <button
                    type="button"
                    disabled={cooldownSeconds > 0}
                    onClick={() => void handleDesignMyGarden()}
                    style={{
                      marginTop: 12,
                      background: "#14331f",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: 25,
                      padding: "10px 24px",
                      fontSize: 15,
                      fontWeight: 700,
                      cursor: cooldownSeconds > 0 ? "not-allowed" : "pointer",
                      opacity: cooldownSeconds > 0 ? 0.75 : 1,
                    }}
                  >
                    Try Again
                  </button>
                )}
              </div>
            )}
          </section>
        </main>

        <footer
          style={{
            textAlign: "center",
            padding: "24px 20px",
            background: "#f7f6ef",
            borderTop: "1px solid #e5e8dc",
            color: "#5f6e5f",
            fontSize: 13,
            lineHeight: 1.6,
          }}
        >
          <div>
            <span>© 5th Room Garden Design Studio</span>
            <span aria-hidden="true" style={{ margin: "0 8px", color: "#9aaf9a" }}>
              ·
            </span>
            <a
              href="https://docs.google.com/forms/d/e/1FAIpQLSc1z4cBP0m-valVNtBDyU4k_Fee3FjCcgJoOq8AwlTzBJLEuA/viewform?usp=publish-editor"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: "#1e3a29",
                fontWeight: 600,
                textDecoration: "underline",
                textUnderlineOffset: 3,
              }}
            >
              Report an Issue
            </a>
          </div>
          <div style={{ marginTop: 4, color: "#718071" }}>
            Your vision. Your garden. Your transformation.
          </div>
        </footer>
      </div>
    </div>
  );
}
