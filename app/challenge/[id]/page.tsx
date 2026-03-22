"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { apiUrl } from "@/lib/api";
import { useParams } from "next/navigation";
import { WORD_SET } from "@/data/words";
import { getDeviceId } from "@/lib/deviceId";
import { soundEngine } from "@/lib/sounds";
import { haptics } from "@/lib/haptics";

// ── Constants ────────────────────────────────────────────────────────────────
const TIMER_DURATION = 10;
const POINTS_BASE = 10;
const POINTS_BONUS_LONG = 5;
const POINTS_BONUS_VERY_LONG = 10;

function getWordPoints(word: string): number {
  const len = word.length;
  if (len >= 8) return POINTS_BASE + POINTS_BONUS_VERY_LONG;
  if (len >= 6) return POINTS_BASE + POINTS_BONUS_LONG;
  return POINTS_BASE;
}

// ── Types ─────────────────────────────────────────────────────────────────────
interface ChallengeRecord {
  id: string;
  seed: string;
  starting_letter: string;
  challenger_score: number | null;
  challenger_chain: string[] | null;
  challenger_device_id: string | null;
  challenged_score: number | null;
  challenged_chain: string[] | null;
  challenged_device_id: string | null;
  status: "pending" | "completed";
  winner: "challenger" | "challenged" | "tie" | null;
}

// ── Confetti ──────────────────────────────────────────────────────────────────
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

// ── Timer bar ─────────────────────────────────────────────────────────────────
function TimerBar({ timeLeft, maxTime }: { timeLeft: number; maxTime: number }) {
  const pct = (timeLeft / maxTime) * 100;
  const isDanger = timeLeft <= 3;
  const barColor = isDanger ? "#EF4444" : pct > 60 ? "#22C55E" : pct > 30 ? "#F59E0B" : "#F97316";

  return (
    <div className="w-full rounded-full overflow-hidden" style={{ height: 12, background: "#1A1A2A" }}>
      <div
        className={`h-full rounded-full timer-bar${isDanger ? " animate-timer-pulse" : ""}`}
        style={{ width: `${pct}%`, background: barColor }}
      />
    </div>
  );
}

// ── Main page component ───────────────────────────────────────────────────────
export default function ChallengePage() {
  const params = useParams<{ id: string }>();
  const challengeId = params.id;

  // Page state
  const [pageState, setPageState] = useState<"loading" | "waiting" | "ready" | "playing" | "submitting" | "results">("loading");
  const [challenge, setChallenge] = useState<ChallengeRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState("");
  const [copied, setCopied] = useState(false);
  const [shareConfirm, setShareConfirm] = useState(false);

  // Game state
  const [chain, setChain] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIMER_DURATION);
  const [inputState, setInputState] = useState<"idle" | "correct" | "wrong">("idle");
  const [inputFocused, setInputFocused] = useState(false);
  const [scoreAnim, setScoreAnim] = useState(false);
  const [lastPoints, setLastPoints] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const usedWords = useRef<Set<string>>(new Set());
  const finalChainRef = useRef<string[]>([]);
  const finalScoreRef = useRef(0);

  // Load challenge + device ID
  useEffect(() => {
    const id = getDeviceId();
    setDeviceId(id);

    async function loadChallenge() {
      try {
        const res = await fetch(apiUrl(`/api/challenge/${challengeId}`));
        if (!res.ok) {
          setError("Challenge not found.");
          setPageState("results");
          return;
        }
        const data: ChallengeRecord = await res.json();
        setChallenge(data);

        if (data.status === "completed") {
          setPageState("results");
        } else if (data.challenger_device_id === id) {
          setPageState("waiting");
        } else {
          setPageState("ready");
        }
      } catch {
        setError("Failed to load challenge.");
        setPageState("results");
      }
    }

    loadChallenge();
  }, [challengeId]);

  // Timer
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

  // End game — submit result
  const endGame = useCallback(async () => {
    stopTimer();
    if (!challenge) return;

    const finalScore = finalScoreRef.current;
    const finalChain = finalChainRef.current;

    setPageState("submitting");

    try {
      const res = await fetch(apiUrl(`/api/challenge/${challengeId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challenged_score: finalScore,
          challenged_chain: finalChain,
          challenged_device_id: deviceId,
        }),
      });
      const updated: ChallengeRecord = await res.json();
      setChallenge(updated);
    } catch {
      // Show results anyway with what we have
      setChallenge(prev => prev ? {
        ...prev,
        challenged_score: finalScore,
        challenged_chain: finalChain,
        status: "completed",
        winner: finalScore > (prev.challenger_score ?? 0) ? "challenged" : finalScore < (prev.challenger_score ?? 0) ? "challenger" : "tie",
      } : prev);
    }

    setPageState("results");
    if (finalScore > (challenge.challenger_score ?? 0)) {
      soundEngine.personalBest();
      haptics.personalBest();
    } else {
      soundEngine.gameOver();
    }
  }, [stopTimer, challenge, challengeId, deviceId]);

  useEffect(() => {
    if (timeLeft === 0 && pageState === "playing") {
      endGame();
    } else if (pageState === "playing" && timeLeft > 0 && timeLeft <= 5) {
      soundEngine.tick();
      if (timeLeft <= 3) haptics.tick();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, pageState]);

  const startGame = useCallback(() => {
    if (!challenge) return;
    const startWord = challenge.seed.toUpperCase();
    usedWords.current = new Set([challenge.seed.toLowerCase()]);
    const initialChain = [startWord];
    setChain(initialChain);
    finalChainRef.current = initialChain;
    setScore(0);
    finalScoreRef.current = 0;
    setInput("");
    setInputState("idle");
    setPageState("playing");
    startTimer();
    setTimeout(() => inputRef.current?.focus(), 100);
  }, [challenge, startTimer]);

  const handleSubmit = useCallback(() => {
    if (pageState !== "playing") return;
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
      const newScore = finalScoreRef.current + pts;
      finalScoreRef.current = newScore;
      setScore(newScore);
      setScoreAnim(true);
      setTimeout(() => setScoreAnim(false), 700);
      const newChain = [...finalChainRef.current, word.toUpperCase()];
      finalChainRef.current = newChain;
      setChain(newChain);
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
  }, [pageState, input, chain, startTimer]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
  };

  const challengeUrl = typeof window !== "undefined"
    ? `${window.location.origin}/challenge/${challengeId}`
    : `https://speedspell.app/challenge/${challengeId}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(challengeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert(challengeUrl);
    }
  };

  const handleShareResult = async () => {
    if (!challenge) return;
    const myScore = challenge.challenged_score ?? score;
    const theirScore = challenge.challenger_score ?? 0;
    const text = myScore > theirScore
      ? `I beat the SpeedSpell challenge ${myScore}-${theirScore}! Think you can do better? ${challengeUrl}`
      : `SpeedSpell challenge: ${theirScore}-${myScore}. Play at ${challengeUrl}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: "SpeedSpell Challenge ⚔️", text });
        return;
      } catch { /* fall through */ }
    }
    try {
      await navigator.clipboard.writeText(text);
      setShareConfirm(true);
      setTimeout(() => setShareConfirm(false), 2000);
    } catch {
      alert(text);
    }
  };

  const visibleChain = chain.slice(-5);
  const currentWord = chain[chain.length - 1] || "";
  const requiredLetter = currentWord[currentWord.length - 1]?.toUpperCase() || "";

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

  // ── Loading ──
  if (pageState === "loading") {
    return (
      <main className="flex flex-col items-center justify-center p-4" style={{ minHeight: "100dvh" }}>
        <div className="text-center animate-fade-in">
          <div className="text-5xl mb-4">⚔️</div>
          <p className="text-lg font-bold text-white mb-2">Loading challenge...</p>
          <p style={{ color: "#6B7280", fontSize: 14 }}>Hang tight</p>
        </div>
      </main>
    );
  }

  // ── Waiting (challenger revisiting) ──
  if (pageState === "waiting") {
    return (
      <main className="flex flex-col items-center justify-center p-4" style={{ minHeight: "100dvh" }}>
        <div className="w-full max-w-sm animate-fade-in text-center">
          <div className="text-5xl mb-4">⏳</div>
          <h1 className="text-3xl font-black text-white mb-2">Challenge Sent!</h1>
          <p className="text-sm mb-6" style={{ color: "#9CA3AF" }}>
            Waiting for your friend to accept the challenge...
          </p>

          <div
            className="rounded-2xl p-5 mb-5 text-left"
            style={{ background: "#0F0F1A", border: "1px solid #1E1E2E" }}
          >
            <p className="text-xs font-bold mb-1 tracking-widest" style={{ color: "#6B7280" }}>YOUR SCORE</p>
            <p className="font-black text-5xl mb-3" style={{ color: "#6366F1" }}>
              {challenge?.challenger_score ?? 0}
            </p>
            <p className="text-xs font-bold mb-2 tracking-widest" style={{ color: "#6B7280" }}>STARTING WORD</p>
            <p className="font-black text-xl text-white uppercase">{challenge?.seed}</p>
          </div>

          <p className="text-xs font-semibold mb-3" style={{ color: "#6B7280" }}>Share the challenge link:</p>
          <div
            className="rounded-xl p-3 mb-4 text-xs font-mono break-all"
            style={{ background: "#0A0A14", border: "1px solid #1E1E2E", color: "#818CF8" }}
          >
            {challengeUrl}
          </div>

          <button
            onClick={handleCopyLink}
            className="w-full py-4 rounded-full font-black text-white mb-3"
            style={{ background: "#6366F1", boxShadow: "0 0 20px rgba(99,102,241,0.4)" }}
          >
            {copied ? "✅ Copied!" : "📋 Copy Challenge Link"}
          </button>

          <a
            href="/"
            className="block w-full py-3 rounded-full font-bold text-center"
            style={{ background: "transparent", border: "2px solid #1E1E2E", color: "#F9FAFB" }}
          >
            ← Back to SpeedSpell
          </a>
        </div>
      </main>
    );
  }

  // ── Ready (about to play) ──
  if (pageState === "ready") {
    return (
      <main className="flex flex-col items-center justify-center p-4" style={{ minHeight: "100dvh" }}>
        <div className="w-full max-w-sm animate-fade-in text-center">
          <div className="text-5xl mb-4">⚔️</div>
          <h1 className="text-3xl font-black text-white mb-2">You&apos;re Challenged!</h1>
          <p className="text-sm mb-6" style={{ color: "#9CA3AF" }}>
            Beat their score to win the challenge.
          </p>

          <div
            className="rounded-2xl p-5 mb-6"
            style={{ background: "#0F0F1A", border: "1px solid #1E1E2E" }}
          >
            <p className="text-xs font-bold mb-1 tracking-widest" style={{ color: "#6B7280" }}>BEAT THIS SCORE</p>
            <p className="font-black text-5xl mb-3" style={{ color: "#F59E0B" }}>
              {challenge?.challenger_score ?? 0}
            </p>
            <p className="text-xs font-bold mb-1 tracking-widest" style={{ color: "#6B7280" }}>STARTING WORD</p>
            <p className="font-black text-2xl text-white uppercase">{challenge?.seed}</p>
          </div>

          <button
            onClick={startGame}
            className="w-full py-4 rounded-full font-black text-xl text-white mb-3"
            style={{ background: "#6366F1", boxShadow: "0 0 20px rgba(99,102,241,0.4)" }}
          >
            ⚔️ Accept Challenge
          </button>

          <a
            href="/"
            className="block w-full py-3 rounded-full font-bold text-center text-sm"
            style={{ background: "transparent", border: "1px solid #1E1E2E", color: "#9CA3AF" }}
          >
            ← Back to SpeedSpell
          </a>
        </div>
      </main>
    );
  }

  // ── Playing ──
  if (pageState === "playing" || pageState === "submitting") {
    return (
      <main className="flex flex-col items-center justify-center p-4" style={{ minHeight: "100dvh" }}>
        <div className="w-full max-w-sm">
          {pageState === "submitting" ? (
            <div className="text-center animate-fade-in">
              <div className="text-5xl mb-4">📊</div>
              <p className="text-lg font-bold text-white">Submitting result...</p>
            </div>
          ) : (
            <div className="animate-fade-in">
              {/* Challenge banner */}
              <div
                className="mb-4 py-2 px-4 rounded-full text-center text-xs font-bold"
                style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.3)", color: "#F59E0B" }}
              >
                ⚔️ Challenge · Beat {challenge?.challenger_score ?? 0} pts to win!
              </div>

              {/* Score + time */}
              <div className="flex items-end justify-between mb-3">
                <div>
                  <p className="text-xs font-bold tracking-widest mb-1" style={{ color: "#4B5563" }}>SCORE</p>
                  <div style={{ position: "relative", display: "inline-block" }}>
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

              <div className="mb-4">
                <TimerBar timeLeft={timeLeft} maxTime={TIMER_DURATION} />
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
                      <span key={word + i} className="flex items-center gap-2">
                        <span
                          className={`word-chip ${isLast ? "word-chip-current animate-slide-from-right" : "word-chip-prev"}`}
                        >
                          {word}
                          <span className="word-chip-badge">{word.length}</span>
                        </span>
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
                  {chain.length} word{chain.length !== 1 ? "s" : ""} chained · ⚔️ Challenge
                </p>
              </div>

              {/* Input */}
              <div
                className={`overflow-hidden mb-3 relative ${inputState === "wrong" ? "animate-shake" : ""}`}
                style={{
                  borderRadius: 999,
                  border: `2px solid ${inputBorderColor}`,
                  boxShadow: inputBoxShadow,
                  transition: "border-color 0.2s, box-shadow 0.2s",
                }}
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={e => setInput(e.target.value.toUpperCase())}
                  onKeyDown={handleKeyDown}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  placeholder={requiredLetter ? `${requiredLetter}...` : ""}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full px-6 py-4 font-bold text-white placeholder-gray-600"
                  style={{ background: "#0F0F1A", fontSize: 24 }}
                />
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

  // ── Results ──
  if (pageState === "results") {
    if (error) {
      return (
        <main className="flex flex-col items-center justify-center p-4" style={{ minHeight: "100dvh" }}>
          <div className="text-center animate-fade-in">
            <div className="text-5xl mb-4">😕</div>
            <p className="text-lg font-bold text-white mb-2">{error}</p>
            <a href="/" className="text-sm font-bold" style={{ color: "#818CF8" }}>← Play SpeedSpell</a>
          </div>
        </main>
      );
    }

    if (!challenge) return null;

    const isChallenger = challenge.challenger_device_id === deviceId;
    const myScore = isChallenger ? (challenge.challenger_score ?? 0) : (challenge.challenged_score ?? score);
    const theirScore = isChallenger ? (challenge.challenged_score ?? 0) : (challenge.challenger_score ?? 0);
    const myChain = isChallenger ? (challenge.challenger_chain ?? []) : (challenge.challenged_chain ?? chain);
    const theirChain = isChallenger ? (challenge.challenged_chain ?? []) : (challenge.challenger_chain ?? []);

    const iWon = challenge.winner === (isChallenger ? "challenger" : "challenged");
    const isTie = challenge.winner === "tie";
    const pending = challenge.status === "pending";

    return (
      <main className="flex flex-col items-center justify-start p-4 pt-8" style={{ minHeight: "100dvh" }}>
        {(iWon || isTie) && <Confetti />}
        <div className="w-full max-w-sm animate-fade-in">
          {/* Result header */}
          <div className="text-center mb-6">
            <div className="text-5xl mb-3">
              {pending ? "⏳" : isTie ? "🤝" : iWon ? "🏆" : "😤"}
            </div>
            <h1 className="text-3xl font-black text-white mb-1">
              {pending
                ? "Challenge Pending"
                : isTie
                ? "It's a Tie!"
                : iWon
                ? "You Won!"
                : "So Close!"}
            </h1>
            <p className="text-sm" style={{ color: "#9CA3AF" }}>
              {pending
                ? "Your friend hasn't played yet"
                : isTie
                ? "An exact tie — well matched!"
                : iWon
                ? "You beat the challenge!"
                : "Try again for the rematch!"}
            </p>
          </div>

          {/* Score comparison */}
          <div
            className="rounded-2xl p-5 mb-4"
            style={{ background: "#0F0F1A", border: "1px solid #1E1E2E" }}
          >
            <div className="grid grid-cols-2 gap-4 mb-4">
              {/* You */}
              <div
                className="rounded-xl p-4 text-center"
                style={{
                  background: "#0A0A14",
                  border: `1px solid ${iWon || isTie ? "#22C55E" : "#1E1E2E"}`,
                }}
              >
                <p className="text-xs font-bold mb-1" style={{ color: "#6B7280" }}>
                  {isChallenger ? "YOU (challenger)" : "YOU"}
                </p>
                <p className="font-black text-4xl" style={{ color: "#6366F1" }}>{myScore}</p>
                <p className="text-xs mt-1" style={{ color: "#9CA3AF" }}>{(myChain as string[]).length} words</p>
              </div>
              {/* Them */}
              <div
                className="rounded-xl p-4 text-center"
                style={{
                  background: "#0A0A14",
                  border: `1px solid ${!iWon && !isTie && !pending ? "#22C55E" : "#1E1E2E"}`,
                }}
              >
                <p className="text-xs font-bold mb-1" style={{ color: "#6B7280" }}>
                  {isChallenger ? "FRIEND" : "CHALLENGER"}
                </p>
                <p className="font-black text-4xl" style={{ color: pending ? "#4B5563" : "#F59E0B" }}>
                  {pending ? "—" : theirScore}
                </p>
                <p className="text-xs mt-1" style={{ color: "#9CA3AF" }}>
                  {pending ? "waiting..." : `${(theirChain as string[]).length} words`}
                </p>
              </div>
            </div>

            {/* Starting word */}
            <div className="text-center">
              <p className="text-xs font-bold mb-1" style={{ color: "#6B7280" }}>STARTING WORD</p>
              <p className="font-black text-xl text-white uppercase">{challenge.seed}</p>
            </div>

            {/* Chains */}
            {(myChain as string[]).length > 0 && (
              <div className="mt-4 rounded-xl p-3" style={{ background: "#0A0A14", border: "1px solid #1E1E2E" }}>
                <p className="text-xs font-bold mb-2" style={{ color: "#6366F1" }}>YOUR CHAIN</p>
                <p className="text-xs leading-relaxed" style={{ color: "#D1D5DB" }}>
                  {(myChain as string[]).slice(0, 8).join(" → ")}
                  {(myChain as string[]).length > 8 ? " ..." : ""}
                </p>
              </div>
            )}
          </div>

          {/* Actions */}
          {!pending && (
            <button
              onClick={handleShareResult}
              className="w-full py-4 rounded-full font-black text-white mb-3 flex items-center justify-center gap-2 text-lg"
              style={{ background: "#F59E0B", boxShadow: "0 0 20px rgba(245,158,11,0.4)" }}
            >
              {shareConfirm ? "✅ Copied!" : iWon ? `🏆 Share Win (${myScore}-${theirScore})` : "📤 Share Result"}
            </button>
          )}

          {pending && (
            <button
              onClick={handleCopyLink}
              className="w-full py-4 rounded-full font-black text-white mb-3"
              style={{ background: "#6366F1", boxShadow: "0 0 20px rgba(99,102,241,0.4)" }}
            >
              {copied ? "✅ Copied!" : "📋 Copy Challenge Link"}
            </button>
          )}

          <a
            href="/"
            className="block w-full py-3 rounded-full font-bold text-center mb-3"
            style={{ background: "transparent", border: "2px solid #1E1E2E", color: "#F9FAFB" }}
          >
            🎮 Play Again
          </a>
        </div>
      </main>
    );
  }

  return null;
}
