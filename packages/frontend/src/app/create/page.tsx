"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { BASE_CHAIN } from "@/config/chains";
import { CreatePacket } from "@/components/DefaultMode/CreatePacket";
import { CreateQuiz } from "@/components/QuizMode/CreateQuiz";

function CreatePageContent() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode") || "default";

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <header className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="text-gray-500 hover:text-gray-700 transition-colors"
            >
              ← Back
            </Link>
            <h1 className="text-2xl font-bold text-red-600">
              {mode === "quiz" ? "Create Quiz" : "Create Lucky Money"}
            </h1>
          </div>
          <ConnectButton showBalance={false} />
        </header>

        {/* Mode-specific Form */}
        <div className="bg-white rounded-2xl shadow-lg p-6">
          {mode === "quiz" ? (
            <CreateQuiz chain={BASE_CHAIN} />
          ) : (
            <CreatePacket chain={BASE_CHAIN} />
          )}
        </div>
      </div>
    </main>
  );
}

export default function CreatePage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <CreatePageContent />
    </Suspense>
  );
}
