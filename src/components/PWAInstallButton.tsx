import { useState } from "react";
import { useOnlineStatus, usePWAInstall } from "@/hooks/usePWAInstall";

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        style={{
          marginTop: 8,
          background: "#1e3a29",
          color: "#ffffff",
          border: "none",
          borderRadius: 20,
          padding: "8px 18px",
          fontSize: 13,
          fontWeight: 600,
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          style={{
            marginTop: 8,
            background: "#edf3e9",
            color: "#1e3a29",
            border: "1px solid #9aaf9a",
            borderRadius: 20,
            padding: "8px 16px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          Install on iPhone / iPad
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 50,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(0, 0, 0, 0.5)",
              padding: 16,
            }}
          >
            <div
              style={{
                width: "100%",
                maxWidth: 360,
                background: "#ffffff",
                color: "#1e3a29",
                borderRadius: 16,
                padding: 24,
                textAlign: "left",
                boxShadow: "0 12px 32px rgba(0, 0, 0, 0.2)",
              }}
            >
              <h3 id="ios-install-title" style={{ margin: "0 0 8px", fontSize: 18 }}>
                Install 5th Room
              </h3>
              <p style={{ margin: "0 0 16px", fontSize: 14, lineHeight: 1.55, color: "#4d5e4d" }}>
                1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                style={{
                  width: "100%",
                  background: "#1e3a29",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: 10,
                  padding: "10px 16px",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      style={{
        background: "#fffbeb",
        color: "#78350f",
        border: "1px solid #f59e0b",
        borderRadius: 10,
        padding: "10px 14px",
        marginBottom: 18,
        fontSize: 13,
        fontWeight: 600,
        textAlign: "center",
      }}
    >
      Offline mode — Using cached app shell. AI generation requires an internet connection.
    </div>
  );
}
