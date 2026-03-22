"use client";

const ROWS = [
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
  ["⌫", "z", "x", "c", "v", "b", "n", "m", "↵"],
];

interface GameKeyboardProps {
  onLetter: (letter: string) => void;
  onBackspace: () => void;
  onSubmit: () => void;
  requiredLetter?: string; // highlight the letter word must start with
  disabled?: boolean;
}

export default function GameKeyboard({
  onLetter,
  onBackspace,
  onSubmit,
  requiredLetter,
  disabled = false,
}: GameKeyboardProps) {
  const handleKey = (key: string) => {
    if (disabled) return;
    if (key === "⌫") onBackspace();
    else if (key === "↵") onSubmit();
    else onLetter(key);
  };

  return (
    <div style={{ width: "100%", userSelect: "none", paddingBottom: 4 }}>
      {ROWS.map((row, ri) => (
        <div
          key={ri}
          style={{ display: "flex", justifyContent: "center", gap: 5, marginBottom: 5 }}
        >
          {row.map((key) => {
            const isRequired =
              requiredLetter &&
              key.toLowerCase() === requiredLetter.toLowerCase() &&
              key !== "⌫" &&
              key !== "↵";
            const isAction = key === "⌫" || key === "↵";

            return (
              <button
                key={key}
                onPointerDown={(e) => {
                  e.preventDefault(); // prevent focus steal / viewport shift
                  handleKey(key);
                }}
                style={{
                  flex: isAction ? 1.4 : 1,
                  maxWidth: isAction ? 52 : 38,
                  minWidth: isAction ? 40 : 28,
                  height: 50,
                  borderRadius: 8,
                  border: isRequired ? "2px solid #C9A96E" : "1px solid #2A2A3A",
                  background: isRequired
                    ? "#C9A96E22"
                    : isAction
                    ? "#1E1E2E"
                    : "#161622",
                  color: isRequired ? "#C9A96E" : "#E5E7EB",
                  fontSize: isAction ? 18 : 16,
                  fontWeight: isRequired ? 800 : 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: isRequired ? "0 0 8px rgba(201,169,110,0.3)" : "none",
                  transition: "background 0.1s",
                  WebkitTapHighlightColor: "transparent",
                  touchAction: "manipulation",
                }}
              >
                {key.toUpperCase()}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
