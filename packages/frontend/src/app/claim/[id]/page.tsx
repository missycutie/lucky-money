"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount, useWriteContract, useWaitForTransactionReceipt, useReadContract } from "wagmi";
import { decodeEventLog } from "viem";
import { formatUnits } from "viem";
import { BASE_CHAIN } from "@/config/chains";
import { HorseEnvelope } from "@/components/LunarNewYear/HorseEnvelope";
import { CelebrationOverlay } from "@/components/LunarNewYear/CelebrationOverlay";

// ABI for LuckyMoney contract
const LUCKY_MONEY_ABI = [
  {
    name: "claim",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [{ name: "packetId", type: "uint256" }],
    outputs: [],
  },
  {
    name: "PacketClaimed",
    type: "event",
    inputs: [
      { name: "packetId", type: "uint256", indexed: true },
      { name: "recipient", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    name: "canClaim",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "packetId", type: "uint256" },
      { name: "user", type: "address" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    name: "packets",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "packetId", type: "uint256" }],
    outputs: [
      { name: "creator", type: "address" },
      { name: "tokenType", type: "uint8" },
      { name: "totalAmount", type: "uint256" },
      { name: "amountPerRecipient", type: "uint256" },
      { name: "remainingAmount", type: "uint256" },
      { name: "claimedCount", type: "uint256" },
      { name: "expiry", type: "uint256" },
      { name: "isRandomSplit", type: "bool" },
      { name: "exists", type: "bool" },
    ],
  },
] as const;

const TOKEN_SYMBOLS = ["ETH", "USDC", "USDT"] as const;
const TOKEN_DECIMALS: Record<number, number> = { 0: 18, 1: 6, 2: 6 };

// Good words when opening envelope — Vietnamese only
const NEW_YEAR_GREETINGS = [
  "Trúng quả rồi!",
  "Cả năm no đủ!",
  "Tiền vô như nước!",
  "Vía lộc đã về!",
  "Phát tài phát lộc!",
  "An khang thịnh vượng!",
  "Năm mới vạn sự như ý!",
];

export default function ClaimPage() {
  const params = useParams();
  const packetId = params.id as string;

  const { address, isConnected } = useAccount();
  const contractAddress = BASE_CHAIN.contracts.luckyMoney;

  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { data: receipt, isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const [claimedAmount, setClaimedAmount] = useState<bigint | null>(null);
  const [successPhase, setSuccessPhase] = useState<"zoom" | "open" | "reveal">("zoom");

  // Decode PacketClaimed from receipt to get amount
  useEffect(() => {
    if (!receipt || !contractAddress || !address) return;
    for (const l of receipt.logs) {
      if (l.address.toLowerCase() !== contractAddress.toLowerCase()) continue;
      try {
        const decoded = decodeEventLog({
          abi: LUCKY_MONEY_ABI,
          eventName: "PacketClaimed",
          data: l.data,
          topics: l.topics,
        });
        if (decoded.args.recipient?.toLowerCase() === address.toLowerCase()) {
          setClaimedAmount(decoded.args.amount);
          break;
        }
      } catch {
        // not PacketClaimed
      }
    }
  }, [receipt, contractAddress, address]);

  // Success animation sequence: zoom -> open -> reveal content
  useEffect(() => {
    if (!isSuccess) {
      setSuccessPhase("zoom");
      return;
    }
    const t1 = setTimeout(() => setSuccessPhase("open"), 600);
    const t2 = setTimeout(() => setSuccessPhase("reveal"), 1400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isSuccess]);

  // Check if user can claim
  const { data: canClaimData } = useReadContract({
    address: contractAddress as `0x${string}`,
    abi: LUCKY_MONEY_ABI,
    functionName: "canClaim",
    args: address ? [BigInt(packetId), address] : undefined,
    query: {
      enabled: !!contractAddress && !!address,
    },
  });

  // Get packet info
  const { data: packetData } = useReadContract({
    address: contractAddress as `0x${string}`,
    abi: LUCKY_MONEY_ABI,
    functionName: "packets",
    args: [BigInt(packetId)],
    query: {
      enabled: !!contractAddress,
    },
  });

  const handleClaim = async () => {
    if (!contractAddress) {
      alert("Contract not deployed yet");
      return;
    }

    try {
      writeContract({
        address: contractAddress as `0x${string}`,
        abi: LUCKY_MONEY_ABI,
        functionName: "claim",
        args: [BigInt(packetId)],
      });
    } catch (err) {
      console.error("Error claiming:", err);
    }
  };

  const tokenType = packetData ? Number(packetData[1]) : 0;
  const tokenSymbol = TOKEN_SYMBOLS[tokenType] ?? "ETH";
  const decimals = TOKEN_DECIMALS[tokenType] ?? 18;
  const displayAmount =
    claimedAmount !== null
      ? formatUnits(claimedAmount, decimals)
      : null;
  const greeting = NEW_YEAR_GREETINGS[Math.floor(Math.random() * NEW_YEAR_GREETINGS.length)];

  return (
    <main className="min-h-screen p-8 lucky-pattern relative overflow-hidden">
      {/* Celebration overlay — triggers on successful claim */}
      <CelebrationOverlay active={isSuccess} />

      {/* Tet horse theme: running horses + lanterns only */}
      <div className="fixed bottom-8 left-0 text-3xl animate-run-across pointer-events-none z-0 opacity-90" style={{ animationDelay: "1s" }}>
        <span className="inline-block animate-horse-run">🐴</span>
      </div>
      <div className="fixed top-[30%] right-0 text-2xl animate-run-across-reverse pointer-events-none z-0 opacity-80" style={{ animationDelay: "4s" }}>
        <span className="inline-block animate-horse-run">🐴</span>
      </div>
      <div className="fixed top-[72%] left-0 text-4xl animate-run-across-fast pointer-events-none z-0 opacity-90" style={{ animationDelay: "2s" }}>
        <span className="inline-block animate-horse-run">🐴</span>
      </div>
      <div className="fixed top-[4%] left-[10%] text-2xl animate-lantern-swing pointer-events-none origin-top z-0 opacity-20">🏮</div>
      <div className="fixed top-[4%] right-[10%] text-2xl animate-lantern-swing pointer-events-none origin-top z-0 opacity-20" style={{ animationDelay: "1s" }}>🏮</div>

      <div className="max-w-lg mx-auto relative z-10">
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
              Claim Lucky Money
            </h1>
          </div>
          <ConnectButton showBalance={false} />
        </header>

        {/* Chain Info */}
        <div className="mb-6 p-4 bg-blue-50 rounded-xl flex items-center gap-3">
          <span className="text-2xl">{BASE_CHAIN.icon}</span>
          <span className="font-medium text-blue-800">{BASE_CHAIN.name}</span>
        </div>

        {/* Banner — Tet horse theme */}
        <div className="mb-6 text-center animate-fade-in">
          <p className="text-sm text-red-400 font-medium tracking-wider">
            <span className="inline-block animate-gallop">🐴</span>
            {" "}Lucky Money{" "}
            <span className="inline-block animate-gallop" style={{ animationDelay: "0.2s" }}>🐴</span>
          </p>
        </div>

        {/* Envelope section — before claim */}
        {!isSuccess && (
          <div className="mb-8">
            {/* Packet info above envelope */}
                {packetData && packetData[8] && (
              <div className="text-center mb-6 space-y-1">
                <h2 className="text-xl font-bold text-red-700">
                  Lucky Money #{packetId}
                </h2>
                <div className="flex justify-center gap-4 text-sm text-gray-600">
                  <span>
                    Token: <strong>{tokenSymbol}</strong>
                  </span>
                  <span>
                    {packetData[7] ? "Random" : "Equal"} Split
                  </span>
                  <span>
                    Claimed: <strong>{packetData[5].toString()}</strong>
                  </span>
                </div>
              </div>
            )}

            {/* Horse Envelope */}
            {!contractAddress ? (
              <div className="text-center p-4 bg-yellow-100 text-yellow-800 rounded-xl">
                <p>Contract not deployed yet</p>
              </div>
            ) : isConnected ? (
              <>
                {canClaimData === true ? (
                  <HorseEnvelope
                    isOpening={isPending || isConfirming}
                    isOpened={false}
                    onOpen={handleClaim}
                    disabled={isPending || isConfirming}
                    buttonLabel={
                      isPending
                        ? "Confirm in Wallet..."
                        : isConfirming
                        ? "Opening..."
                        : "Open Lucky Money!"
                    }
                  />
                ) : canClaimData === false ? (
                  <div className="text-center">
                    <HorseEnvelope
                      isOpening={false}
                      isOpened={false}
                      onOpen={() => {}}
                      disabled={true}
                    />
                    <p className="mt-4 text-red-500 font-medium">
                      Not eligible or already claimed.
                    </p>
                  </div>
                ) : (
                  <div className="text-center">
                    <HorseEnvelope
                      isOpening={false}
                      isOpened={false}
                      onOpen={() => {}}
                      disabled={true}
                      buttonLabel="Checking eligibility..."
                    />
                  </div>
                )}
              </>
            ) : (
              <div className="text-center">
                <HorseEnvelope
                  isOpening={false}
                  isOpened={false}
                  onOpen={() => {}}
                  disabled={true}
                  buttonLabel="Connect wallet to claim"
                />
              </div>
            )}
          </div>
        )}

        {/* Success — Red packet zoom & open, then reveal with fireworks + greeting + amount */}
        {isSuccess && (
          <div className="flex flex-col items-center">
            {/* Red envelope: zoom then open */}
            <div
              className={`red-packet-zoom-wrapper ${
                successPhase === "zoom"
                  ? "animate-red-packet-zoom"
                  : "scale-100"
              }`}
            >
              <HorseEnvelope
                isOpening={false}
                isOpened={successPhase !== "zoom"}
                onOpen={() => {}}
              />
            </div>

            {/* Reveal content after open: greeting + amount + shake for wow */}
            {successPhase === "reveal" && (
              <div className="w-full mt-6 text-center animate-reveal-content space-y-4">
                <p className="text-2xl md:text-3xl font-bold text-red-700 drop-shadow-sm animate-celebrate-shake">
                  {greeting}
                </p>
                {displayAmount !== null && (
                  <p className="text-4xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-600 to-yellow-500 animate-pulse">
                    {displayAmount} {tokenSymbol}
                  </p>
                )}
                <p className="text-gray-600 text-sm">
                  You just got your envelope 🧧
                </p>
                <a
                  href={`${BASE_CHAIN.blockExplorer}/tx/${hash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block mt-4 px-5 py-2.5 bg-red-600 text-white rounded-xl text-sm font-medium hover:bg-red-700 transition-colors"
                >
                  View on BaseScan →
                </a>
              </div>
            )}
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="mt-6 p-4 bg-red-100 text-red-800 rounded-xl">
            {error.message.includes("Not a recipient") ? (
              <p>You’re not in the recipient list.</p>
            ) : error.message.includes("Already claimed") ? (
              <p>Already claimed from this envelope.</p>
            ) : (
              <p>Error: {error.message.slice(0, 100)}</p>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
