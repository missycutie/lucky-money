"use client";

import { useEffect, useState } from "react";

interface Particle {
  id: number;
  x: number;
  y: number;
  type: "coin" | "confetti";
  color: string;
  delay: number;
  duration: number;
  rotation: number;
  size: number;
}

interface CelebrationOverlayProps {
  active: boolean;
}

const CONFETTI_COLORS = [
  "#ffd700", // gold
  "#e53935", // red
  "#ff6f00", // orange
  "#ffeb3b", // yellow
  "#f44336", // bright red
  "#ff9800", // amber
];

// Tet horse theme: just horse + red envelope
const CELEBRATION_EMOJIS = ["🐴", "🧧"];

export function CelebrationOverlay({ active }: CelebrationOverlayProps) {
  const [particles, setParticles] = useState<Particle[]>([]);
  const [emojis, setEmojis] = useState<
    { id: number; emoji: string; x: number; delay: number; duration: number }[]
  >([]);

  useEffect(() => {
    if (!active) {
      setParticles([]);
      setEmojis([]);
      return;
    }

    // Fewer confetti particles — just enough
    const newParticles: Particle[] = [];
    for (let i = 0; i < 28; i++) {
      newParticles.push({
        id: i,
        x: Math.random() * 100,
        y: -(Math.random() * 20),
        type: i < 6 ? "coin" : "confetti",
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        delay: Math.random() * 0.8,
        duration: 1.5 + Math.random() * 1.2,
        rotation: Math.random() * 360,
        size: i < 6 ? 16 + Math.random() * 8 : 5 + Math.random() * 6,
      });
    }
    setParticles(newParticles);

    // Fewer emojis — horse + red envelope only (6 total)
    const newEmojis = Array.from({ length: 6 }, (_, i) => ({
      id: i,
      emoji: CELEBRATION_EMOJIS[i % 2],
      x: 10 + Math.random() * 80,
      delay: Math.random() * 1,
      duration: 1.8 + Math.random() * 1,
    }));
    setEmojis(newEmojis);

    const timer = setTimeout(() => {
      setParticles([]);
      setEmojis([]);
    }, 3800);

    return () => clearTimeout(timer);
  }, [active]);

  if (!active || (particles.length === 0 && emojis.length === 0)) {
    return null;
  }

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {/* Firework burst at center */}
      <div
        className="absolute left-1/2 top-[35%] -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full"
        style={{
          background: "radial-gradient(circle, rgba(255,215,0,0.45) 0%, rgba(255,152,0,0.2) 35%, transparent 70%)",
          animation: "fireworkBurst 1.2s ease-out 0.3s forwards",
        }}
      />
      <div
        className="absolute left-1/2 top-[35%] -translate-x-1/2 -translate-y-1/2 w-80 h-80 rounded-full"
        style={{
          background: "radial-gradient(circle, rgba(233,30,99,0.2) 0%, transparent 55%)",
          animation: "fireworkBurst 1.4s ease-out 0.5s forwards",
        }}
      />
      {/* Confetti and coins */}
      {particles.map((p) => (
        <div
          key={p.id}
          className={p.type === "coin" ? "celebration-coin" : "confetti-piece"}
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: p.size,
            height: p.type === "confetti" ? p.size * 0.6 : p.size,
            backgroundColor: p.type === "confetti" ? p.color : undefined,
            borderRadius: p.type === "confetti" ? "2px" : "50%",
            animation: `${p.type === "coin" ? "coinRain" : "confetti"} ${p.duration}s ease-in ${p.delay}s forwards`,
            transform: `rotate(${p.rotation}deg)`,
          }}
        />
      ))}

      {/* Emoji rain — with wobble effect */}
      {emojis.map((e) => (
        <div
          key={`emoji-${e.id}`}
          className="fixed text-2xl animate-wobble"
          style={{
            left: `${e.x}%`,
            top: "-5%",
            animation: `coinRain ${e.duration}s ease-in ${e.delay}s forwards, wobble ${0.5 + Math.random() * 0.5}s ease-in-out infinite`,
            fontSize: `${1.2 + Math.random() * 1.2}rem`,
            zIndex: 51,
            pointerEvents: "none",
          }}
        >
          {e.emoji}
        </div>
      ))}
    </div>
  );
}
