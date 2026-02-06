"use client";

import { useState } from "react";

interface HorseEnvelopeProps {
  isOpening: boolean;
  isOpened: boolean;
  onOpen: () => void;
  disabled?: boolean;
  buttonLabel?: string;
}

export function HorseEnvelope({
  isOpening,
  isOpened,
  onOpen,
  disabled = false,
  buttonLabel = "Open Lucky Money!",
}: HorseEnvelopeProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div className="flex flex-col items-center gap-6">
      {/* Envelope */}
      <div
        className={`envelope transition-transform duration-500 ${
          hovered && !isOpened && !disabled ? "scale-105" : ""
        } ${isOpened ? "animate-envelope-open" : ""}`}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <div className="envelope-body">
          {/* Inner gold border */}
          <div className="envelope-border-pattern" />

          {/* Top decoration — horses (Tet theme) */}
          <div className="absolute top-6 left-0 right-0 text-center flex justify-center gap-2">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="text-xl opacity-40 animate-float inline-block"
                style={{ animationDelay: `${i * 0.25}s` }}
              >
                🐴
              </span>
            ))}
          </div>

          {/* Gold seal — horse galloping */}
          <div className={`envelope-seal ${hovered && !isOpened ? "animate-pulse-gold" : ""}`}>
            <span className={`text-3xl ${!isOpened ? "animate-gallop" : ""}`}>
              🐴
            </span>
          </div>

          {/* Year / Tết text */}
          <div className="absolute bottom-16 left-0 right-0 text-center animate-breathe">
            <p className="text-lucky-gold text-xs font-bold tracking-[0.3em] opacity-60">
              2026
            </p>
            <p className="text-lucky-gold text-[10px] tracking-[0.2em] opacity-40 mt-1">
              LUCKY MONEY
            </p>
          </div>

          {/* Bottom decoration — horses (Tet theme) */}
          <div className="absolute bottom-6 left-0 right-0 text-center flex justify-center gap-2">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="text-xl opacity-40 animate-sway inline-block"
                style={{ animationDelay: `${i * 0.2}s` }}
              >
                🐴
              </span>
            ))}
          </div>

          {/* Flap */}
          <div
            className={`envelope-flap ${isOpened ? "open" : ""}`}
          >
            {/* Flap decoration */}
            <div className="absolute bottom-[30%] left-1/2 -translate-x-1/2 text-lucky-gold text-xs font-bold tracking-[0.2em] opacity-50">
              LUCKY MONEY
            </div>
          </div>

          {/* Gold shimmer overlay */}
          {!isOpened && (
            <div className="absolute inset-0 gold-shimmer rounded-2xl pointer-events-none" />
          )}
        </div>
      </div>

      {/* Open button */}
      {!isOpened && (
        <button
          onClick={onOpen}
          disabled={disabled || isOpening}
          className="lucky-button w-full max-w-[280px] relative overflow-hidden disabled:opacity-50 disabled:cursor-not-allowed animate-bounce-in"
        >
          {isOpening ? (
            <span className="flex items-center justify-center gap-2">
              <span className="animate-gallop inline-block">🐴</span>
              {buttonLabel}
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              🐴 {buttonLabel}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
