"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount, useWriteContract, useWaitForTransactionReceipt, useReadContract } from "wagmi";
import { formatUnits } from "viem";
import { BASE_CHAIN } from "@/config/chains";
import { decodeQuizLink, hashAnswerEVM } from "@/utils/hashing";
import { joinWords } from "@/utils/shuffle";

// ABI for QuizReward contract
const QUIZ_REWARD_ABI = [
  {
    name: "claimReward",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "quizId", type: "uint256" },
      { name: "submittedHash", type: "bytes32" },
    ],
    outputs: [],
  },
  {
    name: "getTierRewards",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "quizId", type: "uint256" }],
    outputs: [{ name: "", type: "uint256[]" }],
  },
  {
    name: "quizzes",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "", type: "uint256" }],
    outputs: [
      { name: "creator", type: "address" },
      { name: "answerHash", type: "bytes32" },
      { name: "tokenType", type: "uint8" },
      { name: "rewardPerWinner", type: "uint256" },
      { name: "maxWinners", type: "uint256" },
      { name: "winnersCount", type: "uint256" },
      { name: "remainingRewards", type: "uint256" },
      { name: "expiry", type: "uint256" },
      { name: "exists", type: "bool" },
      { name: "isTierMode", type: "bool" },
    ],
  },
] as const;

export default function QuizPage() {
  const params = useParams();
  const { isConnected } = useAccount();
  
  const [quizData, setQuizData] = useState<{
    quizId: string;
    chainId: string;
    words: string[];
    salt: string;
    isTierMode?: boolean;
  } | null>(null);

  const [orderedWords, setOrderedWords] = useState<string[]>([]);
  const [availableWords, setAvailableWords] = useState<string[]>([]);

  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const contractAddress = BASE_CHAIN.contracts.quizReward;

  // Read tier rewards from contract (only for tier mode quizzes)
  const { data: tierRewards } = useReadContract({
    address: contractAddress as `0x${string}` | undefined,
    abi: QUIZ_REWARD_ABI,
    functionName: "getTierRewards",
    args: quizData ? [BigInt(quizData.quizId)] : undefined,
    query: {
      enabled: !!quizData?.isTierMode && !!contractAddress && contractAddress.startsWith("0x"),
    },
  });

  // Read quiz state from contract (for winnersCount in tier mode)
  const { data: quizState } = useReadContract({
    address: contractAddress as `0x${string}` | undefined,
    abi: QUIZ_REWARD_ABI,
    functionName: "quizzes",
    args: quizData ? [BigInt(quizData.quizId)] : undefined,
    query: {
      enabled: !!quizData?.isTierMode && !!contractAddress && contractAddress.startsWith("0x"),
    },
  });

  const winnersCount = quizState ? Number(quizState[5]) : 0;
  const tokenTypeIndex = quizState ? Number(quizState[2]) : 0;
  const tokenSymbol = tokenTypeIndex === 0 ? "ETH" : tokenTypeIndex === 1 ? "USDC" : "USDT";
  const tokenDecimals = tokenTypeIndex === 0 ? 18 : 6;

  // Decode quiz data from URL
  useEffect(() => {
    if (params.id) {
      const decoded = decodeQuizLink(params.id as string);
      if (decoded) {
        setQuizData(decoded);
        setAvailableWords([...decoded.words]);
        setOrderedWords([]);
      }
    }
  }, [params.id]);

  const handleWordClick = (word: string, index: number, fromAvailable: boolean) => {
    if (fromAvailable) {
      // Move from available to ordered
      const newAvailable = [...availableWords];
      newAvailable.splice(index, 1);
      setAvailableWords(newAvailable);
      setOrderedWords([...orderedWords, word]);
    } else {
      // Move from ordered back to available
      const newOrdered = [...orderedWords];
      newOrdered.splice(index, 1);
      setOrderedWords(newOrdered);
      setAvailableWords([...availableWords, word]);
    }
  };

  const handleSubmit = async () => {
    if (!quizData || orderedWords.length !== quizData.words.length) {
      alert("Please arrange all words before submitting");
      return;
    }

    if (!contractAddress) {
      alert("Contract not deployed yet");
      return;
    }

    // Create the answer from ordered words
    const userAnswer = joinWords(orderedWords);
    const answerHash = hashAnswerEVM(userAnswer, quizData.salt);

    try {
      writeContract({
        address: contractAddress as `0x${string}`,
        abi: QUIZ_REWARD_ABI,
        functionName: "claimReward",
        args: [BigInt(quizData.quizId), answerHash],
      });
    } catch (err) {
      console.error("Error claiming reward:", err);
    }
  };

  const handleReset = () => {
    if (quizData) {
      setAvailableWords([...quizData.words]);
      setOrderedWords([]);
    }
  };

  if (!quizData) {
    return (
      <main className="min-h-screen flex items-center justify-center p-8">
        <div className="text-center">
          <p className="text-gray-600 mb-4">Loading quiz...</p>
          <p className="text-sm text-gray-400">If this takes too long, the link may be invalid.</p>
        </div>
      </main>
    );
  }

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
              ← Home
            </Link>
            <h1 className="text-2xl font-bold text-red-600">
              Solve the Quiz 🎯
            </h1>
          </div>
          <ConnectButton showBalance={false} />
        </header>

        {/* Chain Info */}
        <div className="mb-6 p-4 bg-blue-50 rounded-xl flex items-center gap-3">
          <span className="text-2xl">{BASE_CHAIN.icon}</span>
          <span className="font-medium text-blue-800">{BASE_CHAIN.name}</span>
        </div>

        {/* Tier Mode Info */}
        {quizData?.isTierMode && tierRewards && tierRewards.length > 0 && (
          <div className="mb-6 p-4 bg-yellow-50 rounded-xl border border-yellow-200">
            <p className="text-sm font-bold text-gray-800 mb-2">
              Tier Rewards — Solve faster, earn more!
            </p>
            <div className="space-y-1">
              {tierRewards.map((reward, i) => {
                const isCurrent = i === winnersCount;
                const isClaimed = i < winnersCount;
                return (
                  <div
                    key={i}
                    className={`flex justify-between text-sm px-2 py-1 rounded ${
                      isCurrent
                        ? "bg-yellow-200 font-bold"
                        : isClaimed
                        ? "text-gray-400 line-through"
                        : ""
                    }`}
                  >
                    <span>
                      {i === 0 ? "1st" : i === 1 ? "2nd" : i === 2 ? "3rd" : `${i + 1}th`} place
                      {isCurrent && " (next!)"}
                    </span>
                    <span>
                      {formatUnits(reward, tokenDecimals)} {tokenSymbol}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quiz Card */}
        <div className="lucky-card mb-6">
          <h2 className="text-xl font-bold mb-4">
            Rearrange the words to form the correct sentence
          </h2>
          
          {/* Answer Zone */}
          <div className="mb-6">
            <p className="text-sm text-red-100 mb-2">Your answer:</p>
            <div className="word-drop-zone bg-red-800/30 border-red-400 min-h-[80px]">
              {orderedWords.length === 0 ? (
                <p className="text-red-200 text-center">
                  Click words below to add them here
                </p>
              ) : (
                <div className="flex flex-wrap">
                  {orderedWords.map((word, i) => (
                    <button
                      key={`ordered-${i}`}
                      onClick={() => handleWordClick(word, i, false)}
                      className="word-chip bg-yellow-400 text-red-900 hover:bg-yellow-300"
                    >
                      {word}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Available Words */}
          <div>
            <p className="text-sm text-red-100 mb-2">Available words:</p>
            <div className="flex flex-wrap min-h-[60px]">
              {availableWords.map((word, i) => (
                <button
                  key={`available-${i}`}
                  onClick={() => handleWordClick(word, i, true)}
                  className="word-chip"
                >
                  {word}
                </button>
              ))}
              {availableWords.length === 0 && (
                <p className="text-red-200">All words used!</p>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-4">
          <button
            onClick={handleReset}
            className="flex-1 py-3 px-6 bg-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-300 transition-colors"
          >
            Reset
          </button>
          
          {isConnected ? (
            <button
              onClick={handleSubmit}
              disabled={
                orderedWords.length !== quizData.words.length ||
                isPending ||
                isConfirming ||
                !contractAddress
              }
              className="flex-1 lucky-button disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending
                ? "Confirm in Wallet..."
                : isConfirming
                ? "Claiming..."
                : "Submit & Claim Reward 💰"}
            </button>
          ) : (
            <div className="flex-1 text-center py-3">
              <p className="text-gray-500">Connect wallet to claim</p>
            </div>
          )}
        </div>

        {/* Status */}
        {isSuccess && (
          <div className="mt-6 p-4 bg-green-100 text-green-800 rounded-xl text-center">
            <p className="font-bold text-lg">Congratulations! 🎉</p>
            <p>Your answer was correct! Reward claimed successfully.</p>
            <a 
              href={`${BASE_CHAIN.blockExplorer}/tx/${hash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm underline mt-2 block"
            >
              View on BaseScan →
            </a>
          </div>
        )}

        {error && (
          <div className="mt-6 p-4 bg-red-100 text-red-800 rounded-xl">
            {error.message.includes("Incorrect answer") ? (
              <p>Incorrect answer! Try rearranging the words.</p>
            ) : error.message.includes("Already won") ? (
              <p>You have already claimed a reward for this quiz.</p>
            ) : error.message.includes("Max winners") ? (
              <p>Sorry, maximum winners reached for this quiz.</p>
            ) : error.message.includes("Please wait") ? (
              <p>Please wait 30 seconds before trying again.</p>
            ) : (
              <p>Error: {error.message.slice(0, 100)}</p>
            )}
          </div>
        )}

        {/* Instructions */}
        <div className="mt-8 p-4 bg-white rounded-xl shadow-md">
          <h3 className="font-bold text-gray-800 mb-2">How to play:</h3>
          <ol className="text-sm text-gray-600 space-y-1 list-decimal list-inside">
            <li>Click on words to move them to your answer</li>
            <li>Click on words in your answer to move them back</li>
            <li>Arrange all words in the correct order</li>
            <li>Connect your wallet and submit to claim your reward</li>
          </ol>
        </div>
      </div>
    </main>
  );
}
