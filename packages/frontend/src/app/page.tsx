"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import Link from "next/link";
import { BASE_CHAIN } from "@/config/chains";

export default function Home() {
  return (
    <main className="min-h-screen p-8 lucky-pattern relative overflow-hidden">
      {/* Tet horse theme: running horses + lanterns only */}
      <div className="fixed bottom-8 left-0 text-4xl animate-run-across pointer-events-none z-0 opacity-90" style={{ animationDelay: "0s" }}>
        <span className="inline-block animate-horse-run">🐴</span>
      </div>
      <div className="fixed top-[20%] left-0 text-3xl animate-run-across pointer-events-none z-0 opacity-85" style={{ animationDelay: "3s" }}>
        <span className="inline-block animate-horse-run">🐴</span>
      </div>
      <div className="fixed top-[60%] left-0 text-5xl animate-run-across-fast pointer-events-none z-0 opacity-90" style={{ animationDelay: "1s" }}>
        <span className="inline-block animate-horse-run">🐴</span>
      </div>
      <div className="fixed top-[40%] right-0 text-3xl animate-run-across-reverse pointer-events-none z-0 opacity-85" style={{ animationDelay: "5s" }}>
        <span className="inline-block animate-horse-run">🐴</span>
      </div>
      <div className="fixed top-[80%] right-0 text-4xl animate-run-across-reverse pointer-events-none z-0 opacity-90" style={{ animationDelay: "2s" }}>
        <span className="inline-block animate-horse-run">🐴</span>
      </div>
      <div className="fixed top-[5%] left-[8%] text-3xl animate-lantern-swing pointer-events-none origin-top z-0 opacity-20">🏮</div>
      <div className="fixed top-[5%] right-[8%] text-3xl animate-lantern-swing pointer-events-none origin-top z-0 opacity-20" style={{ animationDelay: "1s" }}>🏮</div>

      {/* ========== MAIN CONTENT ========== */}
      <div className="max-w-4xl mx-auto relative z-10">
        {/* Header */}
        <header className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-3">
            <span className="text-4xl animate-gallop">🐴</span>
            <h1 className="text-4xl font-bold text-red-600 animate-slide-up">
              Lucky Money
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-4 py-2 bg-blue-100 rounded-xl">
              <span className="text-lg">{BASE_CHAIN.icon}</span>
              <span className="font-medium text-blue-800">{BASE_CHAIN.name}</span>
            </div>
            <ConnectButton showBalance={false} />
          </div>
        </header>

        {/* Banner */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-6 py-2 bg-red-50 border border-red-200 rounded-full animate-breathe">
            <span className="text-sm animate-gallop">🐴</span>
            <p className="text-sm text-red-600 font-medium tracking-wider">
              Lucky Money
            </p>
            <span className="text-sm animate-gallop" style={{ animationDelay: "0.2s" }}>🐴</span>
          </div>
        </div>

        {/* Mode Selection */}
        <div className="grid md:grid-cols-2 gap-8">
          {/* Default Mode Card */}
          <Link href="/create?mode=default">
            <div className="lucky-card cursor-pointer hover:scale-105 transition-transform relative corner-ornament animate-slide-up">
              <div className="flex items-center gap-3 mb-4">
                <span className="text-4xl animate-gallop">🐴</span>
                <span className="text-3xl animate-wobble">🧧</span>
              </div>
              <h2 className="text-2xl font-bold mb-2">Send Lucky Money</h2>
              <p className="text-red-100">
                Distribute tokens to multiple recipients with equal or random
                splits. Perfect for airdrops, gifts, and celebrations!
              </p>
              <ul className="mt-4 text-sm text-red-100 space-y-1">
                <li>• Select token (ETH, USDC, USDT)</li>
                <li>• Add recipient addresses</li>
                <li>• Choose equal or random split</li>
              </ul>
              {/* Gold shimmer */}
              <div className="absolute inset-0 gold-shimmer rounded-2xl pointer-events-none" />
            </div>
          </Link>

          {/* Quiz Mode Card */}
          <Link href="/create?mode=quiz">
            <div className="lucky-card cursor-pointer hover:scale-105 transition-transform relative corner-ornament animate-slide-up" style={{ animationDelay: "0.15s" }}>
              <div className="flex items-center gap-3 mb-4">
                <span className="text-4xl animate-wobble">🎯</span>
                <span className="text-3xl animate-gallop">🐴</span>
              </div>
              <h2 className="text-2xl font-bold mb-2">Quiz Challenge</h2>
              <p className="text-red-100">
                Create word-scramble quizzes with crypto rewards. Share a link
                and let participants earn by solving puzzles!
              </p>
              <ul className="mt-4 text-sm text-red-100 space-y-1">
                <li>• Enter a secret sentence</li>
                <li>• Set reward pool and max winners</li>
                <li>• Share link with friends</li>
              </ul>
              {/* Gold shimmer */}
              <div className="absolute inset-0 gold-shimmer rounded-2xl pointer-events-none" />
            </div>
          </Link>
        </div>

        {/* Tet horse divider */}
        <div className="mt-12 mb-6 flex items-center justify-center gap-6 text-red-300">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent to-red-200" />
          <span className="text-2xl animate-gallop">🐴</span>
          <span className="text-xl animate-swing-pendulum inline-block origin-top">🏮</span>
          <span className="text-2xl animate-gallop" style={{ animationDelay: "0.2s" }}>🐴</span>
          <div className="h-px flex-1 bg-gradient-to-l from-transparent to-red-200" />
        </div>

        {/* Footer */}
        <footer className="text-center text-gray-500 text-sm">
          <p>Built for Hackathon 2026 | Lucky Money 🧧</p>
          <p className="mt-1 text-xs text-gray-400">
            Cô gái lam hồng with love
          </p>
        </footer>
      </div>
    </main>
  );
}
