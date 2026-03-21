"use client";

// TODO: Replace with @capacitor-community/admob for native

interface AdPlaceholderProps {
  className?: string;
}

export function AdPlaceholder({ className = "" }: AdPlaceholderProps) {
  return (
    <div
      className={`flex items-center justify-center rounded-xl ${className}`}
      style={{
        width: "100%",
        maxWidth: 320,
        height: 50,
        background: "#0A0A14",
        border: "1px dashed #2A2A3A",
        margin: "0 auto",
      }}
      aria-hidden="true"
    >
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: "#374151",
          letterSpacing: "0.05em",
        }}
      >
        Ad
      </span>
    </div>
  );
}
