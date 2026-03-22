"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { WORD_SET, STARTING_WORDS } from "@/data/words";
import { soundEngine, isMuted, toggleMute } from "@/lib/sounds";
import { haptics } from "@/lib/haptics";
import { AdPlaceholder } from "@/app/components/AdPlaceholder";
import { getDeviceId } from "@/lib/deviceId";

// Fix: lock viewport height ONCE on mount — keyboard open/close must NOT update this
function useViewportHeight() {
  useEffect(() => {
    // Capture height before any keyboard can open, never update again
    const vh = window.innerHeight;
    document.documentElement.style.setProperty("--vh", `${vh}px`);
  }, []);
}

type GameState = "idle" | "playing" | "gameover";

type Difficulty = "easy" | "medium" | "hard";
const DIFFICULTY_SETTINGS: Record<Difficulty, { time: number; label: string; tagline: string; color: string }> = {
  easy:   { time: 20, label: "Easy",   tagline: "Word chain. 20 seconds. Get warmed up.", color: "#22C55E" },
  medium: { time: 15, label: "Medium", tagline: "Word chain. 15 seconds. Stay sharp.",    color: "#F59E0B" },
  hard:   { time: 10, label: "Hard",   tagline: "Word chain. 10 seconds. No mercy.",      color: "#EF4444" },
};
const TIMER_DURATION = 10; // fallback only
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
  return STARTING_WORDS[Math.abs(hash) % STARTING_WORDS.length];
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
  localStorage.setItem(key, (getGamesToday() + 1).toString());
}

// ── Streak helpers ───────────────────────────────────────────────────────────
interface StreakData {
  currentStreak: number;
  lastPlayedDate: string;
  bestStreak: number;
}

const STREAK_KEY = "speedspell_streak";

function getStreakData(): StreakData {
  if (typeof window === "undefined") return { currentStreak: 0, lastPlayedDate: "", bestStreak: 0 };
  try {
    const raw = localStorage.getItem(STREAK_KEY);
    return raw ? JSON.parse(raw) : { currentStreak: 0, lastPlayedDate: "", bestStreak: 0 };
  } catch {
    return { currentStreak: 0, lastPlayedDate: "", bestStreak: 0 };
  }
}

function toLocalDateStr(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Updates streak on daily challenge completion. Returns { data, isNewBest }.
function updateDailyStreak(): { data: StreakData; isNewBest: boolean } {
  const today = toLocalDateStr(0);
  const yesterday = toLocalDateStr(-1);
  const prev = getStreakData();

  let newStreak: number;
  if (prev.lastPlayedDate === today) {
    newStreak = prev.currentStreak; // already counted today
  } else if (prev.lastPlayedDate === yesterday) {
    newStreak = prev.currentStreak + 1;
  } else {
    newStreak = 1; // missed days or first time
  }

  const newBest = Math.max(newStreak, prev.bestStreak);
  const isNewBest = newStreak > prev.bestStreak;
  const data: StreakData = { currentStreak: newStreak, lastPlayedDate: today, bestStreak: newBest };
  localStorage.setItem(STREAK_KEY, JSON.stringify(data));
  return { data, isNewBest };
}

function generateShareText(score: number, chain: string[]): string {
  const chainDisplay = chain.slice(0, 8).join(" → ");
  const suffix = chain.length > 8 ? "..." : "";
  return `⚡ SpeedSpell\nScore: ${score} | Chain: ${chain.length} words\n🔗 ${chainDisplay}${suffix}\n\nPlay at speedspell.app`;
}

// ── Confetti (fixed positions to avoid SSR mismatch) ──────────────────────────
const CONFETTI_DATA = [
  { left: 5, delay: 0, color: "#6366F1" },
  { left: 12, delay: 0.15, color: "#F59E0B" },
  { left: 20, delay: 0.08, color: "#22C55E" },
  { left: 28, delay: 0.32, color: "#EC4899" },
  { left: 35, delay: 0.05, color: "#06B6D4" },
  { left: 43, delay: 0.22, color: "#8B5CF6" },
  { left: 50, delay: 0.41, color: "#F97316" },
  { left: 58, delay: 0.12, color: "#10B981" },
  { left: 65, delay: 0.35, color: "#F43F5E" },
  { left: 72, delay: 0.18, color: "#0EA5E9" },
  { left: 80, delay: 0.28, color: "#6366F1" },
  { left: 88, delay: 0.07, color: "#F59E0B" },
  { left: 93, delay: 0.45, color: "#22C55E" },
  { left: 15, delay: 0.52, color: "#EC4899" },
  { left: 47, delay: 0.38, color: "#8B5CF6" },
  { left: 62, delay: 0.25, color: "#06B6D4" },
  { left: 75, delay: 0.14, color: "#F97316" },
  { left: 38, delay: 0.48, color: "#10B981" },
  { left: 55, delay: 0.31, color: "#F43F5E" },
  { left: 85, delay: 0.20, color: "#0EA5E9" },
];

function Confetti() {
  return (
    <div className="confetti-container" aria-hidden="true">
      {CONFETTI_DATA.map((c, i) => (
        <div
          key={i}
          className="confetti-piece"
          style={{ left: `${c.left}%`, animationDelay: `${c.delay}s`, background: c.color }}
        />
      ))}
    </div>
  );
}

// ── Particle burst on correct word ───────────────────────────────────────────
const PARTICLE_DIRS = [
  { tx: 0, ty: -44 }, { tx: 31, ty: -31 }, { tx: 44, ty: 0 }, { tx: 31, ty: 31 },
  { tx: 0, ty: 44 }, { tx: -31, ty: 31 }, { tx: -44, ty: 0 }, { tx: -31, ty: -31 },
];
const PARTICLE_COLORS = ["#22C55E", "#34D399", "#6EE7B7", "#86EFAC", "#22C55E", "#34D399", "#6EE7B7", "#4ADE80"];

function ParticleBurst() {
  return (
    <div className="particle-burst" aria-hidden="true">
      {PARTICLE_DIRS.map((dir, i) => (
        <div
          key={i}
          className="particle"
          style={{
            background: PARTICLE_COLORS[i],
            "--tx": `${dir.tx}px`,
            "--ty": `${dir.ty}px`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  );
}

// ── Word chip with letter-count badge ────────────────────────────────────────
function WordChip({ word, isCurrent, animate }: { word: string; isCurrent: boolean; animate: boolean }) {
  return (
    <span className={`word-chip ${isCurrent ? "word-chip-current" : "word-chip-prev"} ${animate ? "animate-slide-from-right" : ""}`}>
      {word}
      <span className="word-chip-badge">{word.length}</span>
    </span>
  );
}

// ── Timer bar ────────────────────────────────────────────────────────────────
function TimerBar({ timeLeft, maxTime }: { timeLeft: number; maxTime: number }) {
  const pct = (timeLeft / maxTime) * 100;
  const isDanger = timeLeft <= 3;

  let barColor: string;
  let barGlow: string;
  if (isDanger) {
    barColor = "#EF4444";
    barGlow = "";
  } else if (pct > 60) {
    barColor = "#22C55E";
    barGlow = "0 0 10px rgba(34,197,94,0.5)";
  } else if (pct > 30) {
    barColor = "#F59E0B";
    barGlow = "0 0 10px rgba(245,158,11,0.4)";
  } else {
    barColor = "#F97316";
    barGlow = "0 0 10px rgba(249,115,22,0.4)";
  }

  return (
    <div
      className="w-full rounded-full overflow-hidden"
      style={{ height: 12, background: "#1A1A2A" }}
    >
      <div
        className={`h-full rounded-full timer-bar${isDanger ? " animate-timer-pulse" : ""}`}
        style={{ width: `${pct}%`, background: barColor, boxShadow: isDanger ? undefined : barGlow }}
      />
    </div>
  );
}

// ── How to Play Modal ────────────────────────────────────────────────────────
function HowToPlayModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.88)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl p-6 animate-fade-in"
        style={{ background: "#0F0F1A", border: "1px solid #1E1E2E" }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5">
          <h2 className="text-xl font-black text-white">How to Play ⚡</h2>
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
              <p className="font-bold text-white mb-1">Chain words together</p>
              <p>Each word must start with the <span style={{ color: "#818CF8" }} className="font-bold">last letter</span> of the previous word.</p>
            </div>
          </div>

          <div className="flex gap-3 items-start">
            <span className="text-2xl">⏱️</span>
            <div>
              <p className="font-bold text-white mb-1">Beat the clock</p>
              <p>You have <span style={{ color: "#EF4444" }} className="font-bold">10 seconds</span> per word. The bar turns red when time is running out!</p>
            </div>
          </div>

          <div className="flex gap-3 items-start">
            <span className="text-2xl">💎</span>
            <div>
              <p className="font-bold text-white mb-1">Longer words score more</p>
              <p>
                Short words: <span className="font-bold text-white">+10 pts</span><br />
                6+ letters: <span className="font-bold" style={{ color: "#818CF8" }}>+15 pts</span><br />
                8+ letters: <span className="font-bold" style={{ color: "#F59E0B" }}>+20 pts</span>
              </p>
            </div>
          </div>

          <div className="rounded-xl p-4 mt-4" style={{ background: "#0A0A14", border: "1px solid #1E1E2E" }}>
            <p className="text-xs font-bold mb-3" style={{ color: "#818CF8" }}>EXAMPLE CHAIN</p>
            <div className="flex flex-wrap gap-2 items-center">
              {["CAT", "TREE", "EGG", "GRAPE", "ELEPHANT"].map((w, i) => (
                <span key={w} className="flex items-center gap-2">
                  <span
                    className="px-3 py-1 rounded-full text-sm font-bold"
                    style={{ background: i === 4 ? "#6366F1" : "#1E1E2E", color: i === 4 ? "white" : "#E5E7EB" }}
                  >
                    {w}
                  </span>
                  {i < 4 && <span style={{ color: "#374151" }}>→</span>}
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
          className="w-full mt-6 py-3 rounded-full font-bold text-white"
          style={{ background: "#6366F1", boxShadow: "0 0 20px rgba(99,102,241,0.4)" }}
        >
          Let&apos;s Play! ⚡
        </button>
      </div>
    </div>
  );
}

// ── Share Card (game over) ───────────────────────────────────────────────────
function ShareCard({
  score,
  chain,
  isHighScore,
  isPremium,
  onUnlockPremium,
  onPlayAgain,
  highScore,
  seed,
}: {
  score: number;
  chain: string[];
  isHighScore: boolean;
  isPremium: boolean;
  onUnlockPremium: () => void;
  onPlayAgain: () => void;
  highScore: number;
  seed: string;
}) {
  const [copied, setCopied] = useState(false);
  const [challengeStatus, setChallengeStatus] = useState<"idle" | "creating" | "done">("idle");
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
      } catch { /* fall through */ }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert(shareText);
    }
  };

  const handleChallenge = async () => {
    if (challengeStatus !== "idle") return;
    setChallengeStatus("creating");
    try {
      const deviceId = getDeviceId();
      const startingLetter = seed[seed.length - 1] || "";
      const res = await fetch("/api/challenge/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seed,
          starting_letter: startingLetter,
          challenger_score: score,
          challenger_chain: chain,
          challenger_device_id: deviceId,
        }),
      });
      const data = await res.json();
      if (!data.challenge_id) throw new Error("No challenge ID");
      const url = `https://speedspell.app/challenge/${data.challenge_id}`;
      const text = `I scored ${score} in SpeedSpell. Think you can beat me? ${url}`;
      setChallengeStatus("done");
      if (navigator.share) {
        try {
          await navigator.share({ title: "SpeedSpell Challenge ⚔️", text });
          return;
        } catch { /* fall through */ }
      }
      await navigator.clipboard.writeText(text);
    } catch {
      setChallengeStatus("idle");
    }
  };

  return (
    <div className="w-full max-w-sm mx-auto animate-fade-in">
      {/* Score card */}
      <div
        className={`rounded-2xl p-6 mb-4 ${isHighScore ? "animate-gold-pulse" : ""}`}
        style={{
          background: "#0F0F1A",
          border: `1px solid ${isHighScore ? "rgba(245,158,11,0.5)" : "#1E1E2E"}`,
        }}
      >
        {isHighScore && (
          <div
            className="text-center text-sm font-bold mb-4 py-2 rounded-full"
            style={{ background: "rgba(245,158,11,0.15)", color: "#F59E0B" }}
          >
            🏆 New Personal Best!
          </div>
        )}

        <div className="text-center mb-5">
          <p className="text-xs font-bold mb-2 tracking-widest" style={{ color: "#6B7280" }}>
            FINAL SCORE
          </p>
          <p className="font-black animate-score-reveal" style={{ color: "#6366F1", fontSize: 72, lineHeight: 1 }}>
            {score}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-5">
          <div className="text-center">
            <p className="text-2xl font-black text-white">{chain.length}</p>
            <p className="text-xs font-semibold" style={{ color: "#6B7280" }}>words</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-black text-white">{highScore}</p>
            <p className="text-xs font-semibold" style={{ color: "#6B7280" }}>best</p>
          </div>
          <div className="text-center">
            <p className="text-lg font-black uppercase truncate" style={{ color: "#F59E0B" }}>
              {bestWord || "—"}
            </p>
            <p className="text-xs font-semibold" style={{ color: "#6B7280" }}>top word</p>
          </div>
        </div>

        {chain.length > 0 && (
          <div className="rounded-xl p-3" style={{ background: "#0A0A14", border: "1px solid #1E1E2E" }}>
            <p className="text-xs font-bold mb-2" style={{ color: "#6366F1" }}>YOUR CHAIN</p>
            <p className="text-xs leading-relaxed" style={{ color: "#D1D5DB" }}>
              {chain.slice(0, 10).join(" → ")}
              {chain.length > 10 ? " ..." : ""}
            </p>
          </div>
        )}
      </div>

      {/* Share */}
      <button
        onClick={handleShare}
        className="w-full py-4 rounded-full font-black text-white mb-3 flex items-center justify-center gap-2 text-lg"
        style={{ background: "#6366F1", boxShadow: "0 0 20px rgba(99,102,241,0.4)" }}
      >
        {copied ? "✅ Copied!" : "📤 Share Your Score"}
      </button>

      {/* Challenge a Friend */}
      <button
        onClick={handleChallenge}
        disabled={challengeStatus === "creating"}
        className="w-full py-4 rounded-full font-black text-white mb-3 flex items-center justify-center gap-2 text-lg disabled:opacity-60"
        style={{ background: "#F59E0B", boxShadow: "0 0 20px rgba(245,158,11,0.4)" }}
      >
        {challengeStatus === "done"
          ? "⚔️ Challenge Sent! ✓"
          : challengeStatus === "creating"
          ? "Creating challenge..."
          : "⚔️ Challenge a Friend"}
      </button>

      {/* Play Again */}
      <button
        onClick={onPlayAgain}
        className="w-full py-4 rounded-full font-bold mb-3"
        style={{ background: "transparent", border: "2px solid #1E1E2E", color: "#F9FAFB" }}
      >
        🎮 Play Again
      </button>

      {/* Premium upsell */}
      {!isPremium && (
        <button
          onClick={onUnlockPremium}
          className="w-full py-3 rounded-full text-sm font-semibold"
          style={{ background: "transparent", border: "1px solid #2A2A3A", color: "#9CA3AF" }}
        >
          ✨ Remove Ads — $2.99
        </button>
      )}
    </div>
  );
}

// ── Main Game ────────────────────────────────────────────────────────────────
export default function Home() {
  useViewportHeight();
  const [gameState, setGameState] = useState<GameState>("idle");
  const [difficulty, setDifficulty] = useState<Difficulty>(() => {
    if (typeof window !== "undefined") {
      return (localStorage.getItem("speedspell_difficulty") as Difficulty) || "medium";
    }
    return "medium";
  });
  const timerDuration = DIFFICULTY_SETTINGS[difficulty].time;
  const [chain, setChain] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(timerDuration);
  const [inputState, setInputState] = useState<"idle" | "correct" | "wrong">("idle");
  const [inputFocused, setInputFocused] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [showHowTo, setShowHowTo] = useState(false);
  const [isNewHighScore, setIsNewHighScore] = useState(false);
  const [highScore, setHighScore] = useState(0);
  const [isPremium, setIsPremiumState] = useState(false);
  const [isDailyChallenge, setIsDailyChallenge] = useState(false);
  const [scoreAnim, setScoreAnim] = useState(false);
  const [lastPoints, setLastPoints] = useState(0);
  const [showParticles, setShowParticles] = useState(false);
  const [streak, setStreak] = useState<StreakData>({ currentStreak: 0, lastPlayedDate: "", bestStreak: 0 });
  const [isNewBestStreak, setIsNewBestStreak] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showInterstitial, setShowInterstitial] = useState(false);
  const [currentSeed, setCurrentSeed] = useState("");

  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const usedWords = useRef<Set<string>>(new Set());

  useEffect(() => {
    setHighScore(getStoredHighScore());
    setIsPremiumState(getIsPremium());
    setStreak(getStreakData());
    setMuted(isMuted());

    // Handle ?premium=success redirect from Stripe
    const params = new URLSearchParams(window.location.search);
    if (params.get("premium") === "success") {
      setIsPremium(true);
      setIsPremiumState(true);
      // Clean URL without reloading
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  // Track keyboard height so content shifts up above it during gameplay
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const onResize = () => {
      const kbHeight = window.innerHeight - (window.visualViewport?.height ?? window.innerHeight);
      setKeyboardHeight(kbHeight > 0 ? kbHeight : 0);
    };
    window.visualViewport.addEventListener("resize", onResize);
    return () => window.visualViewport?.removeEventListener("resize", onResize);
  }, []);

  // Sync timeLeft when difficulty changes on idle screen
  useEffect(() => {
    if (gameState === "idle") setTimeLeft(timerDuration);
  }, [difficulty, timerDuration, gameState]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    setTimeLeft(timerDuration);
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

  useEffect(() => {
    if (timeLeft === 0 && gameState === "playing") {
      endGame();
    } else if (gameState === "playing" && timeLeft > 0 && timeLeft <= 5) {
      soundEngine.tick();
      if (timeLeft <= 3) haptics.tick();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, gameState]);

  const endGame = useCallback(() => {
    stopTimer();
    setGameState("gameover");
    // Show interstitial every 3 games for free users
    if (!getIsPremium()) {
      const total = getGamesToday();
      if (total > 0 && total % 3 === 0) {
        setShowInterstitial(true);
      }
    }
    const finalScore = score;
    const stored = getStoredHighScore();
    if (finalScore > stored) {
      setStoredHighScore(finalScore);
      setHighScore(finalScore);
      setIsNewHighScore(true);
      soundEngine.personalBest();
      haptics.personalBest();
    } else {
      setIsNewHighScore(false);
      soundEngine.gameOver();
    }
    if (isDailyChallenge) {
      const { data, isNewBest } = updateDailyStreak();
      setStreak(data);
      setIsNewBestStreak(isNewBest);
    } else {
      setIsNewBestStreak(false);
    }
  }, [stopTimer, score, isDailyChallenge]);

  const startGame = useCallback((daily = false) => {
    incrementGamesToday(); // track for analytics only
    const startWord = daily ? getDailyStartWord() : getRandomStartWord();
    setCurrentSeed(startWord.toLowerCase());
    usedWords.current = new Set([startWord.toLowerCase()]);
    setChain([startWord.toUpperCase()]);
    setScore(0);
    setInput("");
    setInputState("idle");
    setIsNewHighScore(false);
    setIsDailyChallenge(daily);
    // Focus input BEFORE setting gameState so keyboard is already up when game renders
    inputRef.current?.focus();
    setGameState("playing");
    startTimer();
  }, [startTimer]);

  const handleSubmit = useCallback(() => {
    if (gameState !== "playing") return;
    const word = input.trim().toLowerCase();
    if (!word) return;

    const currentWord = chain[chain.length - 1].toLowerCase();
    const requiredFirstLetter = currentWord[currentWord.length - 1];

    const isValid =
      word[0] === requiredFirstLetter &&
      WORD_SET.has(word) &&
      !usedWords.current.has(word);

    if (isValid) {
      usedWords.current.add(word);
      const pts = getWordPoints(word);
      setLastPoints(pts);
      setScore(prev => prev + pts);
      setScoreAnim(true);
      setTimeout(() => setScoreAnim(false), 700);
      setShowParticles(true);
      setTimeout(() => setShowParticles(false), 500);
      setChain(prev => [...prev, word.toUpperCase()]);
      setInput("");
      setInputState("correct");
      setTimeout(() => setInputState("idle"), 500);
      soundEngine.correct();
      haptics.correct();
      startTimer();
    } else {
      setInputState("wrong");
      setTimeout(() => {
        setInputState("idle");
        setInput("");
      }, 500);
      soundEngine.wrong();
      haptics.wrong();
    }
  }, [gameState, input, chain, startTimer]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleUnlockPremium = async () => {
    try {
      const res = await fetch("/api/create-checkout", { method: "POST" });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        // Fallback: grant locally if Stripe not configured
        setIsPremium(true);
        setIsPremiumState(true);
      }
    } catch {
      // Fallback
      setIsPremium(true);
      setIsPremiumState(true);
    }
  };

  // Free model: unlimited play with ads. $2.99 removes ads only.
  const canPlay = true;

  const visibleChain = chain.slice(-5);
  const currentWord = chain[chain.length - 1] || "";
  const requiredLetter = currentWord[currentWord.length - 1]?.toUpperCase() || "";

  // Input border based on state + focus
  const inputBorderColor =
    inputState === "correct" ? "#22C55E" :
    inputState === "wrong" ? "#EF4444" :
    inputFocused ? "#6366F1" :
    "#1E1E2E";
  const inputBoxShadow =
    inputState === "correct" ? "0 0 24px rgba(34,197,94,0.35)" :
    inputState === "wrong" ? "0 0 24px rgba(239,68,68,0.35)" :
    inputFocused ? "0 0 20px rgba(99,102,241,0.4)" :
    "none";

  return (
    <main
      className="flex flex-col items-center justify-center p-4"
      style={{ height: "var(--vh, 100dvh)", overflow: "hidden", position: "fixed", width: "100%", top: 0, left: 0, paddingBottom: keyboardHeight > 0 ? keyboardHeight : 0, boxSizing: "border-box", transition: "padding-bottom 0.15s ease" }}
    >
      {showHowTo && <HowToPlayModal onClose={() => setShowHowTo(false)} />}

      {/* ── Game Over Overlay ── */}
      {gameState === "gameover" && (
        <div
          className="fixed inset-0 z-40 flex flex-col items-center justify-end pb-8 px-4 animate-fade-in"
          style={{ background: "rgba(10,10,15,0.95)", backdropFilter: "blur(10px)" }}
        >
          {(isNewHighScore || isNewBestStreak) && <Confetti />}
          <div className="w-full max-w-sm">
            <div className="text-center mb-5">
              <p className="text-5xl mb-2">💀</p>
              <h2 className="text-3xl font-black text-white">Time&apos;s Up!</h2>
              <p className="text-sm mt-1" style={{ color: "#9CA3AF" }}>
                {chain.length > 1
                  ? `You chained ${chain.length} words`
                  : "Better luck next time!"}
              </p>
            </div>

            {/* Streak update banner */}
            {isDailyChallenge && streak.currentStreak > 0 && (
              <div
                className="mb-4 py-3 px-4 rounded-2xl flex items-center justify-between"
                style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.3)" }}
              >
                <div className="flex items-center gap-2">
                  <span className="text-xl">🔥</span>
                  <span className="font-black text-xl" style={{ color: "#F59E0B" }}>{streak.currentStreak}</span>
                  <span className="text-sm font-semibold" style={{ color: "#F59E0B" }}>day streak</span>
                  {isNewBestStreak && (
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: "#F59E0B", color: "#000" }}>NEW BEST!</span>
                  )}
                </div>
                <span className="text-xs font-semibold" style={{ color: "#9CA3AF" }}>Best: {streak.bestStreak}</span>
              </div>
            )}

            {/* Banner ad — free users */}
            {!isPremium && (
              <div className="mb-4">
                <AdPlaceholder />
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
              seed={currentSeed}
            />
          </div>
        </div>
      )}

      <div className="w-full max-w-sm">

        {/* ── Interstitial ad overlay (free users, every 3 games) ── */}
      {showInterstitial && !isPremium && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 animate-fade-in"
          style={{ background: "rgba(10,10,15,0.97)" }}
        >
          <p className="text-xs font-bold mb-3 tracking-widest" style={{ color: "#6B7280" }}>ADVERTISEMENT</p>
          <div
            className="w-full max-w-xs rounded-2xl flex items-center justify-center mb-6"
            style={{ height: 250, background: "#0F0F1A", border: "1px dashed #2A2A3A" }}
          >
            <span style={{ color: "#374151", fontSize: 12, fontWeight: 600 }}>Ad</span>
          </div>
          <button
            onClick={() => setShowInterstitial(false)}
            className="w-full max-w-xs py-3 rounded-full font-bold text-white"
            style={{ background: "#6366F1", boxShadow: "0 0 20px rgba(99,102,241,0.4)" }}
          >
            Continue →
          </button>
          <button
            onClick={handleUnlockPremium}
            className="mt-3 text-sm font-semibold"
            style={{ color: "#9CA3AF" }}
          >
            ✨ Remove Ads — $2.99
          </button>
        </div>
      )}

      {/* ── Mute toggle (always visible) ── */}
        {gameState !== "gameover" && (
          <button
            onClick={() => setMuted(toggleMute())}
            className="fixed top-4 right-4 z-30 w-10 h-10 rounded-full flex items-center justify-center text-lg"
            style={{ background: "#0F0F1A", border: "1px solid #1E1E2E" }}
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? "🔇" : "🔊"}
          </button>
        )}

        {/* Hidden input — always mounted so we can focus it before state changes (prevents keyboard jump) */}
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={e => setInput(e.target.value.toLowerCase())}
          onKeyDown={handleKeyDown}
          onFocus={(e) => { setInputFocused(true); e.target.scrollIntoView = () => {}; }}
          onBlur={() => {
            setInputFocused(false);
            if (gameState === "playing") setTimeout(() => inputRef.current?.focus(), 10);
          }}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          inputMode="text"
          aria-hidden={gameState !== "playing"}
          style={{
            position: "absolute",
            opacity: 0,
            pointerEvents: gameState === "playing" ? "none" : "none",
            width: 1,
            height: 1,
            top: 0,
            left: 0,
          }}
        />

        {/* ── IDLE ── */}
        {gameState === "idle" && (
          <div className="animate-fade-in text-center">
            <div className="mb-8">
              <div className="text-6xl mb-3">⚡</div>
              <h1 className="text-5xl font-black tracking-tight text-white mb-2">
                SpeedSpell
              </h1>
              <p className="text-sm font-semibold" style={{ color: DIFFICULTY_SETTINGS[difficulty].color }}>
                {DIFFICULTY_SETTINGS[difficulty].tagline}
              </p>
            </div>

            {highScore > 0 && (
              <div
                className="mb-6 py-3 px-5 rounded-full inline-flex items-center gap-2"
                style={{ background: "#0F0F1A", border: "1px solid #1E1E2E" }}
              >
                <span style={{ color: "#F59E0B" }}>🏆</span>
                <span className="text-sm font-semibold" style={{ color: "#9CA3AF" }}>
                  Best: <span className="text-white font-black">{highScore}</span>
                </span>
              </div>
            )}

            {/* Streak display */}
            {streak.currentStreak > 0 && (
              <div
                className="mb-5 py-3 px-5 rounded-full inline-flex items-center gap-3"
                style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.25)" }}
              >
                <span className="text-lg">🔥</span>
                <span className="font-black text-xl" style={{ color: "#F59E0B" }}>{streak.currentStreak}</span>
                <span className="text-sm font-semibold" style={{ color: "#F59E0B" }}>day streak</span>
                <span className="text-xs" style={{ color: "#6B7280" }}>|</span>
                <span className="text-sm" style={{ color: "#9CA3AF" }}>
                  Best: <span className="font-black text-white">{streak.bestStreak}</span>
                </span>
              </div>
            )}

            {!isPremium && (
              <div className="mb-6 text-xs font-semibold" style={{ color: "#9CA3AF" }}>
                Free forever · ads support the game
              </div>
            )}

            {/* Difficulty Selector */}
            <div className="flex gap-2 mb-5">
              {(["easy", "medium", "hard"] as Difficulty[]).map((d) => {
                const s = DIFFICULTY_SETTINGS[d];
                const active = difficulty === d;
                return (
                  <button
                    key={d}
                    onClick={() => {
                      setDifficulty(d);
                      localStorage.setItem("speedspell_difficulty", d);
                    }}
                    className="flex-1 py-2 rounded-xl font-bold text-sm transition-all"
                    style={{
                      background: active ? s.color + "22" : "#0F0F1A",
                      border: `1px solid ${active ? s.color : "#1E1E2E"}`,
                      color: active ? s.color : "#6B7280",
                    }}
                  >
                    {s.label}
                    <div className="text-xs font-normal opacity-70">{s.time}s</div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-3 mb-6">
              <button
                onClick={() => startGame(false)}
                className="w-full py-4 rounded-full font-black text-lg text-white"
                style={{ background: "#6366F1", boxShadow: "0 0 20px rgba(99,102,241,0.4)" }}
              >
                ⚡ Play Now
              </button>

              <button
                onClick={() => startGame(true)}
                className="w-full py-3 rounded-full font-bold text-sm"
                style={{ background: "transparent", border: "1px solid #2A2A3A", color: "#D1D5DB" }}
              >
                📅 Daily Challenge
              </button>
            </div>

            <button
              onClick={() => setShowHowTo(true)}
              className="text-sm font-bold"
              style={{ color: "#818CF8" }}
            >
              How to play?
            </button>

            {/* Banner ad — free users */}
            {!isPremium && (
              <div className="mt-6">
                <AdPlaceholder />
              </div>
            )}

            {!isPremium && (
              <div className="mt-4">
                <button
                  onClick={handleUnlockPremium}
                  className="text-sm font-bold"
                  style={{ color: "#818CF8" }}
                >
                  ✨ Remove Ads — $2.99
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── PLAYING ── */}
        {gameState === "playing" && (
          <div className="animate-fade-in">
            {/* Score + time */}
            <div className="flex items-end justify-between mb-3">
              <div>
                <p className="text-xs font-bold tracking-widest mb-1" style={{ color: "#4B5563" }}>SCORE</p>
                <div className="float-up-container">
                  <p
                    className={`font-black ${scoreAnim ? "animate-score-pop" : ""}`}
                    style={{ color: "#6366F1", fontSize: 36, lineHeight: 1 }}
                  >
                    {score}
                  </p>
                  {scoreAnim && lastPoints > 0 && (
                    <span className="float-up-text">+{lastPoints}</span>
                  )}
                </div>
              </div>

              <div className="text-right">
                <p className="text-xs font-bold tracking-widest mb-1" style={{ color: "#4B5563" }}>TIME</p>
                <p
                  className="font-black"
                  style={{ color: timeLeft <= 3 ? "#EF4444" : "#9CA3AF", fontSize: 28, lineHeight: 1 }}
                >
                  {timeLeft}s
                </p>
              </div>
            </div>

            {/* Full-width timer bar */}
            <div className="mb-4">
              <TimerBar timeLeft={timeLeft} maxTime={timerDuration} />
            </div>

            {/* Chain display */}
            <div
              className="rounded-2xl p-3 mb-4 overflow-x-auto"
              style={{ background: "#0F0F1A", border: "1px solid #1E1E2E", minHeight: 58 }}
            >
              <div className="flex gap-2 items-center w-max">
                {visibleChain.map((word, i) => {
                  const isLast = i === visibleChain.length - 1;
                  return (
                    <span key={word} className="flex items-center gap-2">
                      <WordChip word={word} isCurrent={isLast} animate={isLast} />
                      {i < visibleChain.length - 1 && (
                        <span style={{ color: "#374151", fontSize: 11 }}>→</span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Prompt */}
            <div className="mb-4 text-center">
              <p className="text-sm font-semibold" style={{ color: "#9CA3AF" }}>
                Type a word starting with{" "}
                <span className="font-black text-2xl" style={{ color: "#818CF8" }}>
                  {requiredLetter}
                </span>
              </p>
              <p className="text-xs mt-1" style={{ color: "#4B5563" }}>
                {chain.length} word{chain.length !== 1 ? "s" : ""} chained
                {isDailyChallenge && <span style={{ color: "#818CF8" }}> · 📅 Daily</span>}
              </p>
            </div>

            {/* Pill input */}
            <div
              className={`overflow-hidden mb-3 relative ${inputState === "wrong" ? "animate-shake" : ""}`}
              style={{
                borderRadius: 999,
                border: `2px solid ${inputBorderColor}`,
                boxShadow: inputBoxShadow,
                transition: "border-color 0.2s, box-shadow 0.2s",
              }}
            >
              {/* Visual input — styled display only; hidden input above handles actual focus/keyboard */}
              <div
                className="w-full px-6 py-4 font-bold text-white"
                style={{ background: "#0F0F1A", fontSize: 24, minHeight: 60, display: "flex", alignItems: "center" }}
                onClick={() => inputRef.current?.focus()}
              >
                {input || <span style={{ color: "#4B5563" }}>type a word...</span>}
                <span style={{ display: "inline-block", width: 2, height: "1em", background: "#6366F1", marginLeft: 2, animation: "blink 1s step-end infinite" }} />
              </div>
              {showParticles && <ParticleBurst />}
            </div>

            <button
              onClick={handleSubmit}
              className="w-full py-3 rounded-full font-black text-white"
              style={{ background: "#6366F1", boxShadow: "0 0 20px rgba(99,102,241,0.4)" }}
            >
              Submit ↵
            </button>

            <div className="mt-4 flex justify-center text-xs font-semibold" style={{ color: "#374151" }}>
              <span>6+ letters: +15 pts · 8+: +20 pts</span>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
