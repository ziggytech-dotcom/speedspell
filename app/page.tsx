"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { WORD_SET, STARTING_WORDS, WORDS } from "@/data/words";

// Fix: lock viewport height so keyboard doesn't push content up on mobile
function useViewportHeight() {
  useEffect(() => {
    const setVh = () => {
      const vh = window.visualViewport?.height ?? window.innerHeight;
      document.documentElement.style.setProperty("--vh", `${vh}px`);
    };
    setVh();
    window.visualViewport?.addEventListener("resize", setVh);
    window.addEventListener("resize", setVh);
    return () => {
      window.visualViewport?.removeEventListener("resize", setVh);
      window.removeEventListener("resize", setVh);
    };
  }, []);
}

type GameState = "idle" | "playing" | "gameover";

const TIMER_DURATION = 10; // seconds
const POINTS_BASE = 10;
const POINTS_BONUS_LONG = 5;    // 6+ letters
const POINTS_BONUS_VERY_LONG = 10; // 8+ letters
const FREE_GAMES_PER_DAY = 5;

function getWordPoints(word: string): number {
  const len = word.length;
  if (len >= 8) return POINTS_BASE + POINTS_BONUS_VERY_LONG;
  if (len >= 6) return POINTS_BASE + POINTS_BONUS_LONG;
  return POINTS_BASE;
}

function getDailyStartWord(): string {
  const dateStr = new Date().toDateString();
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash << 5) - hash + dateStr.charCodeAt(i);
    hash |= 0;
  }
  const idx = Math.abs(hash) % STARTING_WORDS.length;
  return STARTING_WORDS[idx];
}

function getRandomStartWord(): string {
  return STARTING_WORDS[Math.floor(Math.random() * STARTING_WORDS.length)];
}

function getStoredHighScore(): number {
  if (typeof window === "undefined") return 0;
  return parseInt(localStorage.getItem("speedspell_highscore") || "0", 10);
}

function setStoredHighScore(score: number): void {
  localStorage.setItem("speedspell_highscore", score.toString());
}

function getIsPremium(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem("speedspell_premium") === "true";
}

function setIsPremium(val: boolean): void {
  localStorage.setItem("speedspell_premium", val.toString());
}

function getGamesToday(): number {
  if (typeof window === "undefined") return 0;
  const key = `speedspell_games_${new Date().toDateString()}`;
  return parseInt(localStorage.getItem(key) || "0", 10);
}

function incrementGamesToday(): void {
  const key = `speedspell_games_${new Date().toDateString()}`;
  const current = getGamesToday();
  localStorage.setItem(key, (current + 1).toString());
}

function generateShareText(score: number, chain: string[]): string {
  const chainDisplay = chain.slice(0, 8).join(" → ");
  const suffix = chain.length > 8 ? "..." : "";
  return `⚡ SpeedSpell\nScore: ${score} | Chain: ${chain.length} words\n🔗 ${chainDisplay}${suffix}\n\nPlay at speedspell.app`;
}

// How to Play Modal
function HowToPlayModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.85)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl p-6 animate-fade-in"
        style={{ background: "#111", border: "1px solid #2a2a2a" }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5">
          <h2 className="text-xl font-bold text-white">How to Play ⚡</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white text-2xl leading-none"
          >
            ×
          </button>
        </div>

        <div className="space-y-4 text-sm" style={{ color: "#ccc" }}>
          <div className="flex gap-3 items-start">
            <span className="text-2xl">🔗</span>
            <div>
              <p className="font-semibold text-white mb-1">Chain words together</p>
              <p>Each word must start with the <span style={{ color: "#6366F1" }} className="font-bold">last letter</span> of the previous word.</p>
            </div>
          </div>

          <div className="flex gap-3 items-start">
            <span className="text-2xl">⏱️</span>
            <div>
              <p className="font-semibold text-white mb-1">Beat the clock</p>
              <p>You have <span style={{ color: "#EF4444" }} className="font-bold">10 seconds</span> per word. The bar turns red when time is running out!</p>
            </div>
          </div>

          <div className="flex gap-3 items-start">
            <span className="text-2xl">💎</span>
            <div>
              <p className="font-semibold text-white mb-1">Longer words score more</p>
              <p>
                Short words: <span className="font-bold text-white">+10 pts</span><br />
                6+ letters: <span className="font-bold" style={{ color: "#6366F1" }}>+15 pts</span><br />
                8+ letters: <span className="font-bold" style={{ color: "#F59E0B" }}>+20 pts</span>
              </p>
            </div>
          </div>

          <div
            className="rounded-xl p-4 mt-4"
            style={{ background: "#1a1a2e", border: "1px solid #2a2a3e" }}
          >
            <p className="text-xs font-semibold mb-3" style={{ color: "#6366F1" }}>EXAMPLE CHAIN</p>
            <div className="flex flex-wrap gap-2 items-center">
              {["CAT", "TREE", "EGG", "GRAPE", "ELEPHANT"].map((w, i) => (
                <span key={w} className="flex items-center gap-2">
                  <span
                    className="px-3 py-1 rounded-full text-sm font-bold"
                    style={{
                      background: i === 4 ? "#6366F1" : "#1F2937",
                      color: i === 4 ? "white" : "#E5E7EB",
                    }}
                  >
                    {w}
                  </span>
                  {i < 4 && <span style={{ color: "#4B5563" }}>→</span>}
                </span>
              ))}
            </div>
            <p className="text-xs mt-2" style={{ color: "#6B7280" }}>
              CAT ends in T → TREE starts with T → EGG → GRAPE → ELEPHANT...
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full mt-6 py-3 rounded-xl font-bold text-white"
          style={{ background: "#6366F1" }}
        >
          Let&apos;s Play! ⚡
        </button>
      </div>
    </div>
  );
}

// Timer Bar Component
function TimerBar({ timeLeft, maxTime }: { timeLeft: number; maxTime: number }) {
  const pct = (timeLeft / maxTime) * 100;
  const isDanger = timeLeft <= 3;

  return (
    <div
      className="w-full rounded-full overflow-hidden"
      style={{ height: 8, background: "#1F1F1F" }}
    >
      <div
        className={`h-full rounded-full timer-bar ${isDanger ? "animate-timer-pulse" : ""}`}
        style={{
          width: `${pct}%`,
          background: isDanger
            ? "#EF4444"
            : pct > 60
            ? "#6366F1"
            : "#F59E0B",
        }}
      />
    </div>
  );
}

// Share Card Component
function ShareCard({
  score,
  chain,
  isHighScore,
  isPremium,
  onUnlockPremium,
  onPlayAgain,
  highScore,
}: {
  score: number;
  chain: string[];
  isHighScore: boolean;
  isPremium: boolean;
  onUnlockPremium: () => void;
  onPlayAgain: () => void;
  highScore: number;
}) {
  const [copied, setCopied] = useState(false);
  const shareText = generateShareText(score, chain);

  const bestWord = chain.reduce(
    (best, w) => (getWordPoints(w) > getWordPoints(best) ? w : best),
    chain[0] || ""
  );

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "SpeedSpell ⚡", text: shareText });
        return;
      } catch {
        // fall through to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback: show in alert
      alert(shareText);
    }
  };

  return (
    <div className="w-full max-w-sm mx-auto animate-fade-in">
      {/* Score card */}
      <div
        className="rounded-2xl p-6 mb-4"
        style={{ background: "#111", border: "1px solid #1F1F1F" }}
      >
        {isHighScore && (
          <div
            className="text-center text-sm font-bold mb-3 py-2 rounded-lg animate-score-pop"
            style={{ background: "rgba(99,102,241,0.2)", color: "#818CF8" }}
          >
            🎉 New Personal Best!
          </div>
        )}

        <div className="text-center mb-5">
          <p className="text-sm font-medium mb-1" style={{ color: "#9CA3AF" }}>
            FINAL SCORE
          </p>
          <p className="text-6xl font-black" style={{ color: "#6366F1" }}>
            {score}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-5">
          <div className="text-center">
            <p className="text-2xl font-bold text-white">{chain.length}</p>
            <p className="text-xs" style={{ color: "#9CA3AF" }}>words</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-white">{highScore}</p>
            <p className="text-xs" style={{ color: "#9CA3AF" }}>best</p>
          </div>
          <div className="text-center">
            <p
              className="text-lg font-bold uppercase truncate"
              style={{ color: "#F59E0B" }}
            >
              {bestWord || "—"}
            </p>
            <p className="text-xs" style={{ color: "#9CA3AF" }}>top word</p>
            <p className="text-xs" style={{ color: "#4B5563" }}>your best play</p>
          </div>
        </div>

        {/* Chain preview */}
        {chain.length > 0 && (
          <div
            className="rounded-xl p-3"
            style={{ background: "#0A0A0A", border: "1px solid #1F1F1F" }}
          >
            <p className="text-xs font-semibold mb-2" style={{ color: "#6366F1" }}>
              YOUR CHAIN
            </p>
            <p className="text-xs leading-relaxed" style={{ color: "#D1D5DB" }}>
              {chain.slice(0, 10).join(" → ")}
              {chain.length > 10 ? " ..." : ""}
            </p>
          </div>
        )}
      </div>

      {/* Share button */}
      <button
        onClick={handleShare}
        className="w-full py-4 rounded-xl font-bold text-white mb-3 flex items-center justify-center gap-2 text-lg"
        style={{ background: "#6366F1" }}
      >
        {copied ? "✅ Copied!" : "📤 Share Your Score"}
      </button>

      {/* Play Again */}
      <button
        onClick={onPlayAgain}
        className="w-full py-4 rounded-xl font-bold mb-3"
        style={{
          background: "transparent",
          border: "2px solid #1F1F1F",
          color: "#F9FAFB",
        }}
      >
        🎮 Play Again
      </button>

      {/* Premium upsell */}
      {!isPremium && (
        <button
          onClick={onUnlockPremium}
          className="w-full py-3 rounded-xl text-sm font-semibold"
          style={{
            background: "transparent",
            border: "1px solid #2A2A2A",
            color: "#9CA3AF",
          }}
        >
          ✨ Remove ads &amp; unlock unlimited — $2.99
        </button>
      )}
    </div>
  );
}

export default function Home() {
  useViewportHeight();
  const [gameState, setGameState] = useState<GameState>("idle");
  const [chain, setChain] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIMER_DURATION);
  const [inputState, setInputState] = useState<"idle" | "correct" | "wrong">("idle");
  const [showHowTo, setShowHowTo] = useState(false);
  const [isNewHighScore, setIsNewHighScore] = useState(false);
  const [highScore, setHighScore] = useState(0);
  const [isPremium, setIsPremiumState] = useState(false);
  const [isDailyChallenge, setIsDailyChallenge] = useState(false);
  const [scoreAnim, setScoreAnim] = useState(false);
  const [lastPoints, setLastPoints] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const usedWords = useRef<Set<string>>(new Set());

  // Load persisted state
  useEffect(() => {
    setHighScore(getStoredHighScore());
    setIsPremiumState(getIsPremium());
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    setTimeLeft(TIMER_DURATION);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          timerRef.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [stopTimer]);

  // Watch for timer hitting 0 → game over
  useEffect(() => {
    if (timeLeft === 0 && gameState === "playing") {
      endGame();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, gameState]);

  const endGame = useCallback(() => {
    stopTimer();
    setGameState("gameover");
    const finalScore = score;
    const stored = getStoredHighScore();
    if (finalScore > stored) {
      setStoredHighScore(finalScore);
      setHighScore(finalScore);
      setIsNewHighScore(true);
    } else {
      setIsNewHighScore(false);
    }
  }, [stopTimer, score]);

  const startGame = useCallback((daily = false) => {
    // Check free game limit
    if (!getIsPremium() && getGamesToday() >= FREE_GAMES_PER_DAY) {
      return;
    }
    incrementGamesToday();

    const startWord = daily ? getDailyStartWord() : getRandomStartWord();
    usedWords.current = new Set([startWord.toLowerCase()]);
    setChain([startWord.toUpperCase()]);
    setScore(0);
    setInput("");
    setInputState("idle");
    setIsNewHighScore(false);
    setIsDailyChallenge(daily);
    setGameState("playing");
    startTimer();

    // Auto-focus input
    setTimeout(() => inputRef.current?.focus(), 100);
  }, [startTimer]);

  const handleSubmit = useCallback(() => {
    if (gameState !== "playing") return;
    const word = input.trim().toLowerCase();
    if (!word) return;

    const currentWord = chain[chain.length - 1].toLowerCase();
    const requiredFirstLetter = currentWord[currentWord.length - 1];

    // Validate
    const isValid =
      word[0] === requiredFirstLetter &&
      WORD_SET.has(word) &&
      !usedWords.current.has(word);

    if (isValid) {
      // Correct!
      usedWords.current.add(word);
      const pts = getWordPoints(word);
      setLastPoints(pts);
      setScore(prev => prev + pts);
      setScoreAnim(true);
      setTimeout(() => setScoreAnim(false), 300);
      setChain(prev => [...prev, word.toUpperCase()]);
      setInput("");
      setInputState("correct");
      setTimeout(() => setInputState("idle"), 500);
      startTimer();
    } else {
      // Wrong
      setInputState("wrong");
      setTimeout(() => {
        setInputState("idle");
        setInput("");
      }, 500);
    }
  }, [gameState, input, chain, startTimer]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleUnlockPremium = () => {
    setIsPremium(true);
    setIsPremiumState(true);
  };

  const gamesLeft = FREE_GAMES_PER_DAY - getGamesToday();
  const canPlay = isPremium || gamesLeft > 0;

  // Chain display: show last 5 words
  const visibleChain = chain.slice(-5);
  const currentWord = chain[chain.length - 1] || "";
  const requiredLetter = currentWord[currentWord.length - 1]?.toUpperCase() || "";

  // Input border/glow based on state
  const inputStyle = {
    idle: { borderColor: "#2A2A2A", boxShadow: "none" },
    correct: { borderColor: "#22C55E", boxShadow: "0 0 20px rgba(34,197,94,0.3)" },
    wrong: { borderColor: "#EF4444", boxShadow: "0 0 20px rgba(239,68,68,0.3)" },
  }[inputState];

  return (
    <main
      className="flex flex-col items-center justify-center p-4"
      style={{ background: "#0A0A0A", minHeight: "var(--vh, 100dvh)" }}
    >
      {showHowTo && <HowToPlayModal onClose={() => setShowHowTo(false)} />}

      <div className="w-full max-w-sm">

        {/* IDLE STATE */}
        {gameState === "idle" && (
          <div className="animate-fade-in text-center">
            {/* Logo */}
            <div className="mb-8">
              <div className="text-6xl mb-3">⚡</div>
              <h1 className="text-4xl font-black tracking-tight text-white mb-2">
                SpeedSpell
              </h1>
              <p style={{ color: "#9CA3AF" }} className="text-sm">
                Word chain. 10 seconds. No mercy.
              </p>
            </div>

            {/* High score */}
            {highScore > 0 && (
              <div
                className="mb-6 py-3 px-4 rounded-xl inline-flex items-center gap-2"
                style={{ background: "#111", border: "1px solid #1F1F1F" }}
              >
                <span style={{ color: "#F59E0B" }}>🏆</span>
                <span style={{ color: "#9CA3AF" }} className="text-sm">
                  Best:{" "}
                  <span className="text-white font-bold">{highScore}</span>
                </span>
              </div>
            )}

            {/* Game limit warning */}
            {!isPremium && (
              <div
                className="mb-6 py-2 px-4 rounded-lg text-xs"
                style={{ color: "#9CA3AF" }}
              >
                {canPlay
                  ? `${gamesLeft} free game${gamesLeft !== 1 ? "s" : ""} left today`
                  : "Daily limit reached — upgrade for unlimited"}
              </div>
            )}

            {/* Play buttons */}
            <div className="space-y-3 mb-6">
              <button
                onClick={() => startGame(false)}
                disabled={!canPlay}
                className="w-full py-4 rounded-xl font-bold text-lg text-white disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                style={{ background: "#6366F1" }}
              >
                ⚡ Play Now
              </button>

              <button
                onClick={() => startGame(true)}
                disabled={!canPlay}
                className="w-full py-3 rounded-xl font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  background: "transparent",
                  border: "1px solid #2A2A2A",
                  color: "#D1D5DB",
                }}
              >
                📅 Daily Challenge
              </button>
            </div>

            <button
              onClick={() => setShowHowTo(true)}
              className="text-sm"
              style={{ color: "#6366F1" }}
            >
              How to play?
            </button>

            {!isPremium && !canPlay && (
              <div className="mt-4">
                <button
                  onClick={handleUnlockPremium}
                  className="text-sm font-semibold"
                  style={{ color: "#818CF8" }}
                >
                  ✨ Unlock Premium — $2.99
                </button>
              </div>
            )}
          </div>
        )}

        {/* PLAYING STATE */}
        {gameState === "playing" && (
          <div className="animate-fade-in">
            {/* Top bar: score + timer */}
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-xs" style={{ color: "#6B7280" }}>SCORE</p>
                <p
                  className={`text-3xl font-black text-white ${scoreAnim ? "animate-score-pop" : ""}`}
                  style={{ color: "#6366F1", lineHeight: 1 }}
                >
                  {score}
                  {lastPoints > 0 && scoreAnim && (
                    <span
                      className="text-sm font-normal ml-1"
                      style={{ color: "#22C55E" }}
                    >
                      +{lastPoints}
                    </span>
                  )}
                </p>
              </div>

              <div className="text-right">
                <p className="text-xs mb-1" style={{ color: "#6B7280" }}>
                  {timeLeft}s
                </p>
                <div style={{ width: 120 }}>
                  <TimerBar timeLeft={timeLeft} maxTime={TIMER_DURATION} />
                </div>
              </div>
            </div>

            {/* Chain display */}
            <div
              className="rounded-xl p-3 mb-4 min-h-[60px] flex items-center"
              style={{ background: "#111", border: "1px solid #1F1F1F" }}
            >
              <div className="flex flex-wrap gap-2 items-center w-full">
                {visibleChain.map((word, i) => {
                  const isLast = i === visibleChain.length - 1;
                  return (
                    <span key={`${word}-${i}`} className="flex items-center gap-2">
                      <span
                        className={`word-chip ${isLast ? "word-chip-current" : "word-chip-prev"} animate-slide-in`}
                      >
                        {word}
                      </span>
                      {i < visibleChain.length - 1 && (
                        <span style={{ color: "#374151", fontSize: 12 }}>→</span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Prompt */}
            <div className="mb-3 text-center">
              <p className="text-sm" style={{ color: "#9CA3AF" }}>
                Type a word starting with{" "}
                <span
                  className="font-bold text-xl"
                  style={{ color: "#6366F1" }}
                >
                  {requiredLetter}
                </span>
              </p>
              <p className="text-xs mt-1" style={{ color: "#4B5563" }}>
                {chain.length} word{chain.length !== 1 ? "s" : ""} chained
              </p>
            </div>

            {/* Input */}
            <div
              className={`rounded-xl overflow-hidden mb-2 transition-all ${
                inputState === "wrong" ? "animate-shake" : ""
              }`}
              style={{
                border: `2px solid ${inputStyle.borderColor}`,
                boxShadow: inputStyle.boxShadow,
                transition: "border-color 0.2s, box-shadow 0.2s",
              }}
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={e => setInput(e.target.value.toLowerCase())}
                onKeyDown={handleKeyDown}
                placeholder={`${requiredLetter.toLowerCase()}...  (3–8 letters)`}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                className="w-full px-4 py-4 text-xl font-bold text-white placeholder-gray-600"
                style={{ background: "#111", fontSize: 24 }}
              />
            </div>

            <button
              onClick={handleSubmit}
              className="w-full py-3 rounded-xl font-bold text-white"
              style={{ background: "#6366F1" }}
            >
              Submit ↵
            </button>

            {/* Hint row */}
            <div className="mt-4 flex justify-between text-xs" style={{ color: "#4B5563" }}>
              <span>6+ letters: +15pts | 8+: +20pts</span>
              {isDailyChallenge && (
                <span style={{ color: "#818CF8" }}>📅 Daily</span>
              )}
            </div>
          </div>
        )}

        {/* GAME OVER STATE */}
        {gameState === "gameover" && (
          <div>
            <div className="text-center mb-6">
              <p className="text-4xl mb-2">💀</p>
              <h2 className="text-2xl font-black text-white">Time&apos;s Up!</h2>
              <p className="text-sm mt-1" style={{ color: "#9CA3AF" }}>
                {chain.length > 1
                  ? `You chained ${chain.length} words`
                  : "Better luck next time!"}
              </p>
            </div>

            {/* Ad placeholder (free users) */}
            {!isPremium && (
              <div
                className="mb-4 rounded-xl flex items-center justify-center"
                style={{
                  height: 60,
                  background: "#0F0F0F",
                  border: "1px dashed #2A2A2A",
                  color: "#374151",
                  fontSize: 11,
                }}
              >
                📢 Ad space — Upgrade to remove
              </div>
            )}

            <ShareCard
              score={score}
              chain={chain}
              isHighScore={isNewHighScore}
              isPremium={isPremium}
              onUnlockPremium={handleUnlockPremium}
              onPlayAgain={() => setGameState("idle")}
              highScore={highScore}
            />
          </div>
        )}
      </div>
    </main>
  );
}
