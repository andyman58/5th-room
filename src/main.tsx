import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { GardenStudio } from "@/components/GardenStudio";
import "./styles.css";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Service worker registration may fail on unsupported preview origins; ignore cleanly.
    });
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GardenStudio />
  </StrictMode>,
);
