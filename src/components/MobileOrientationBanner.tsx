import { useEffect, useState } from "react";

function isMobilePortrait(): boolean {
  if (typeof window === "undefined") return false;
  return window.innerWidth <= 768 && window.innerHeight > window.innerWidth;
}

export function MobileOrientationBanner() {
  const [visible, setVisible] = useState<boolean>(() => isMobilePortrait());
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const updateVisibility = () => {
      setVisible(isMobilePortrait());
    };

    updateVisibility();
    window.addEventListener("resize", updateVisibility);
    window.addEventListener("orientationchange", updateVisibility);

    const mediaQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(max-width: 768px) and (orientation: portrait)")
        : null;
    mediaQuery?.addEventListener?.("change", updateVisibility);

    return () => {
      window.removeEventListener("resize", updateVisibility);
      window.removeEventListener("orientationchange", updateVisibility);
      mediaQuery?.removeEventListener?.("change", updateVisibility);
    };
  }, []);

  if (dismissed || !visible) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="mobile-orientation-banner"
      style={{
        position: "fixed",
        top: 12,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 60,
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        maxWidth: "calc(100vw - 24px)",
        padding: "9px 12px 9px 16px",
        borderRadius: 9999,
        backgroundColor: "#14331f",
        color: "#ffffff",
        fontSize: 13,
        fontWeight: 500,
        lineHeight: 1.3,
        boxShadow: "0 8px 22px rgba(20, 51, 31, 0.28)",
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
        Rotate phone sideways for a larger garden view
      </span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss rotate phone tip"
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 24,
          height: 24,
          padding: 0,
          border: "none",
          borderRadius: "50%",
          background: "rgba(255, 255, 255, 0.16)",
          color: "#ffffff",
          fontSize: 16,
          lineHeight: 1,
          cursor: "pointer",
          flexShrink: 0,
        }}
      >
        ×
      </button>
    </div>
  );
}
