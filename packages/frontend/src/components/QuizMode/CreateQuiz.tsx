"use client";

import { useState, useEffect, useMemo } from "react";
import { useAccount, useWriteContract, useWaitForTransactionReceipt, useReadContract, useSimulateContract } from "wagmi";
import { parseUnits, formatUnits } from "viem";
import { ChainConfig, TokenType } from "@/config/chains";
import { TokenSelector } from "@/components/TokenSelector";
import { shuffleWords } from "@/utils/shuffle";
import { generateSalt, hashAnswerEVM, encodeQuizLink } from "@/utils/hashing";

// ERC20 ABI for approvals
const ERC20_ABI = [
  {
    name: "approve",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    name: "allowance",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

// ABI for QuizReward contract
const QUIZ_REWARD_ABI = [
  {
    name: "createQuiz",
    type: "function",
    stateMutability: "payable",
    inputs: [
      { name: "answerHash", type: "bytes32" },
      { name: "tokenType", type: "uint8" },
      { name: "amount", type: "uint256" },
      { name: "rewardPerWinner", type: "uint256" },
      { name: "maxWinners", type: "uint256" },
      { name: "expiry", type: "uint256" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "createTieredQuiz",
    type: "function",
    stateMutability: "payable",
    inputs: [
      { name: "answerHash", type: "bytes32" },
      { name: "tokenType", type: "uint8" },
      { name: "amount", type: "uint256" },
      { name: "rewards", type: "uint256[]" },
      { name: "expiry", type: "uint256" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "quizCounter",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "USDC",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    name: "USDT",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
] as const;

interface CreateQuizProps {
  chain: ChainConfig;
}

export function CreateQuiz({ chain }: CreateQuizProps) {
  const { isConnected, address } = useAccount();
  const [selectedToken, setSelectedToken] = useState<TokenType>("native");
  const [sentence, setSentence] = useState("");
  const [rewardPerWinner, setRewardPerWinner] = useState("");
  const [maxWinners, setMaxWinners] = useState("5");
  const [expiryHours, setExpiryHours] = useState("24");
  const [shareableLink, setShareableLink] = useState("");
  const [quizPreview, setQuizPreview] = useState<string[]>([]);
  const [needsApproval, setNeedsApproval] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isTierMode, setIsTierMode] = useState(false);
  const [totalPool, setTotalPool] = useState("");

  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });



  const contractAddress = chain.contracts.quizReward;
  const tokenAddress = selectedToken !== "native" ? chain.tokens[selectedToken].address : undefined;

  // Verify contract is deployed by reading quizCounter
  const { data: quizCounter } = useReadContract({
    address: contractAddress as `0x${string}` | undefined,
    abi: QUIZ_REWARD_ABI,
    functionName: "quizCounter",
    query: {
      enabled: !!contractAddress && contractAddress.startsWith("0x"),
    },
  });

  // Check allowance for ERC20 tokens
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: tokenAddress as `0x${string}` | undefined,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: address && contractAddress && tokenAddress 
      ? [address, contractAddress as `0x${string}`]
      : undefined,
    query: {
      enabled: !!address && !!contractAddress && !!tokenAddress && selectedToken !== "native",
    },
  });

  // Refetch allowance when token or amount changes
  useEffect(() => {
    if (selectedToken !== "native" && tokenAddress && address && contractAddress) {
      refetchAllowance();
    }
  }, [selectedToken, rewardPerWinner, maxWinners, refetchAllowance, tokenAddress, address, contractAddress]);

  // Check if approval is needed
  useEffect(() => {
    if (selectedToken !== "native" && allowance !== undefined && tokenAddress) {
      const token = chain.tokens[selectedToken];
      let totalAmount: bigint;
      if (isTierMode) {
        if (!totalPool) { setNeedsApproval(false); return; }
        totalAmount = parseUnits(totalPool, token.decimals);
      } else {
        if (!rewardPerWinner || !maxWinners) { setNeedsApproval(false); return; }
        const parsedReward = parseUnits(rewardPerWinner, token.decimals);
        totalAmount = parsedReward * BigInt(maxWinners);
      }
      setNeedsApproval(allowance < totalAmount);
    } else {
      setNeedsApproval(false);
    }
  }, [allowance, rewardPerWinner, maxWinners, selectedToken, tokenAddress, chain.tokens, isTierMode, totalPool]);

  // Preview shuffled words
  const handleSentenceChange = (value: string) => {
    setSentence(value);
    if (value.trim()) {
      setQuizPreview(shuffleWords(value));
    } else {
      setQuizPreview([]);
    }
  };

  // Calculate tier rewards using linear weight decay
  const tierBreakdown = useMemo(() => {
    if (!isTierMode || !totalPool || !maxWinners) return [];
    const pool = parseFloat(totalPool);
    const n = parseInt(maxWinners);
    if (pool <= 0 || n <= 0 || isNaN(pool) || isNaN(n)) return [];

    const totalWeight = (n * (n + 1)) / 2;
    const tiers: number[] = [];
    for (let i = 0; i < n; i++) {
      tiers.push((pool * (n - i)) / totalWeight);
    }
    return tiers;
  }, [isTierMode, totalPool, maxWinners]);

  // Calculate tier rewards as bigints for contract call
  // Must be in descending order and sum exactly to totalBigInt
  const tierRewardsBigInt = useMemo(() => {
    if (!isTierMode || !totalPool || !maxWinners) return [];
    const token = chain.tokens[selectedToken];
    const n = parseInt(maxWinners);
    if (n <= 0) return [];

    try {
      const totalBigInt = parseUnits(totalPool, token.decimals);
      if (totalBigInt === BigInt(0)) return [];

      // Calculate rewards in descending order (first winner gets most)
      // Use weighted distribution: first gets weight n, second gets (n-1), etc.
      const totalWeight = BigInt((n * (n + 1)) / 2);
      const rewards: bigint[] = [];
      let allocated = BigInt(0);
      
      // Calculate all tiers in descending order
      for (let i = 0; i < n; i++) {
        const weight = BigInt(n - i);
        let reward: bigint;
        
        if (i === n - 1) {
          // Last tier gets remainder to ensure exact sum
          reward = totalBigInt - allocated;
        } else {
          // Calculate proportional reward
          reward = (totalBigInt * weight) / totalWeight;
          // Ensure minimum of 1 to avoid zero
          if (reward === BigInt(0)) reward = BigInt(1);
        }
        
        // Ensure descending order: if this reward > previous, cap it
        if (rewards.length > 0 && reward > rewards[rewards.length - 1]) {
          reward = rewards[rewards.length - 1];
        }
        
        rewards.push(reward);
        allocated += reward;
      }
      
      // Adjust last tier to ensure exact sum (might need to add/subtract)
      const currentSum = rewards.reduce((a, b) => a + b, BigInt(0));
      const difference = totalBigInt - currentSum;
      
      if (difference !== BigInt(0)) {
        // Adjust the last reward to make sum exact
        rewards[rewards.length - 1] += difference;
        
        // If this violates descending order, redistribute
        if (rewards.length > 1 && rewards[rewards.length - 1] > rewards[rewards.length - 2]) {
          // Move excess to previous tiers
          let excess = rewards[rewards.length - 1] - rewards[rewards.length - 2];
          rewards[rewards.length - 1] = rewards[rewards.length - 2];
          
          // Distribute excess upward (simplified: add to first tier)
          rewards[0] += excess;
        }
      }
      
      // Final validation: ensure descending order and all > 0
      for (let i = 0; i < rewards.length; i++) {
        if (rewards[i] === BigInt(0)) {
          console.error("Reward at index", i, "is zero");
          return [];
        }
        if (i > 0 && rewards[i] > rewards[i - 1]) {
          console.error("Rewards not in descending order:", rewards.map(r => r.toString()));
          return [];
        }
      }
      
      // Verify sum equals totalBigInt
      const sum = rewards.reduce((a, b) => a + b, BigInt(0));
      if (sum !== totalBigInt) {
        console.error("Rewards sum mismatch:", sum.toString(), "vs", totalBigInt.toString());
        return [];
      }
      
      return rewards;
    } catch (err) {
      console.error("Error calculating tier rewards:", err);
      return [];
    }
  }, [isTierMode, totalPool, maxWinners, selectedToken, chain.tokens]);

  const { writeContract: writeApproveContract, data: approveHash } = useWriteContract();
  const { isLoading: isApprovingTx, isSuccess: isApproveSuccess } = useWaitForTransactionReceipt({
    hash: approveHash,
  });

  const handleApprove = async () => {
    if (!tokenAddress || !contractAddress) return;

    setIsApproving(true);
    try {
      const token = chain.tokens[selectedToken];
      let totalAmount: bigint;
      if (isTierMode) {
        if (!totalPool) return;
        totalAmount = parseUnits(totalPool, token.decimals);
      } else {
        if (!rewardPerWinner || !maxWinners) return;
        const parsedReward = parseUnits(rewardPerWinner, token.decimals);
        totalAmount = parsedReward * BigInt(maxWinners);
      }

      await writeApproveContract({
        address: tokenAddress as `0x${string}`,
        abi: ERC20_ABI,
        functionName: "approve",
        args: [contractAddress as `0x${string}`, totalAmount],
      });
    } catch (err) {
      console.error("Error approving:", err);
      setIsApproving(false);
    }
  };

  // Refetch allowance when approval succeeds
  useEffect(() => {
    if (isApproveSuccess) {
      refetchAllowance();
      setIsApproving(false);
    }
  }, [isApproveSuccess, refetchAllowance]);

  // Log errors for debugging
  useEffect(() => {
    if (error) {
      console.error("Quiz creation error:", error);
      console.error("Error details:", {
        message: error.message,
        shortMessage: error.shortMessage,
        cause: error.cause,
        name: error.name,
        stack: error.stack,
      });
    }
  }, [error]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!contractAddress) {
      alert("Contract not deployed yet. Please deploy first.");
      return;
    }

    if (!sentence.trim() || sentence.trim().split(/\s+/).length < 2) {
      alert("Please enter a sentence with at least 2 words");
      return;
    }

    if (!maxWinners || parseInt(maxWinners) <= 0) {
      alert("Maximum winners must be at least 1");
      return;
    }

    if (isTierMode) {
      if (!totalPool || parseFloat(totalPool) <= 0) {
        alert("Total reward pool must be greater than 0");
        return;
      }
      if (tierRewardsBigInt.length === 0) {
        alert("Error calculating tier rewards. Please check your inputs.");
        return;
      }
    } else {
      if (!rewardPerWinner || parseFloat(rewardPerWinner) <= 0) {
        alert("Reward per winner must be greater than 0");
        return;
      }
    }

    if (needsApproval) {
      alert("Please approve token spending first");
      return;
    }

    const salt = generateSalt();
    const answerHash = hashAnswerEVM(sentence, salt);

    if (answerHash === "0x0000000000000000000000000000000000000000000000000000000000000000") {
      alert("Error: Invalid answer hash. Please try again.");
      return;
    }

    const token = chain.tokens[selectedToken];
    const expiry = Math.floor(Date.now() / 1000) + parseInt(expiryHours) * 3600;

    const currentTime = Math.floor(Date.now() / 1000);
    if (expiry <= currentTime) {
      alert("Error: Expiry must be in the future. Please increase the expiry hours.");
      return;
    }

    const tokenTypeIndex = selectedToken === "native" ? 0 : selectedToken === "usdc" ? 1 : 2;

    // Generate shareable link with shuffled words
    const shuffledWords = shuffleWords(sentence);
    const linkData = encodeQuizLink({
      quizId: "1",
      chainId: chain.id,
      words: shuffledWords,
      salt: salt,
      isTierMode: isTierMode || undefined,
    });

    const baseUrl = typeof window !== "undefined" ? window.location.origin : "";
    setShareableLink(`${baseUrl}/quiz/${linkData}`);

    // Validate contract address format
    if (!contractAddress || !contractAddress.startsWith("0x") || contractAddress.length !== 42) {
      alert("Invalid contract address. Please check your environment variables.");
      return;
    }

    if (isTierMode) {
      // Tiered quiz
      const totalBigInt = parseUnits(totalPool, token.decimals);

      // Validate tier rewards before sending
      if (tierRewardsBigInt.length === 0) {
        alert("Error: Failed to calculate tier rewards. Please check your inputs.");
        return;
      }

      if (tierRewardsBigInt.length > 100) {
        alert("Error: Too many tiers (max 100). Please reduce max winners.");
        return;
      }

      // Verify all rewards are > 0 and in descending order
      for (let i = 0; i < tierRewardsBigInt.length; i++) {
        if (tierRewardsBigInt[i] === BigInt(0)) {
          alert(`Error: Tier ${i + 1} reward is zero. Please check your inputs.`);
          return;
        }
        if (i > 0 && tierRewardsBigInt[i] > tierRewardsBigInt[i - 1]) {
          alert(`Error: Rewards not in descending order. Tier ${i + 1} (${formatUnits(tierRewardsBigInt[i], token.decimals)}) is greater than Tier ${i} (${formatUnits(tierRewardsBigInt[i - 1], token.decimals)})`);
          console.error("Invalid rewards array:", tierRewardsBigInt.map(r => r.toString()));
          return;
        }
      }

      // Verify sum matches total (contract requires amount >= sum)
      const sum = tierRewardsBigInt.reduce((a, b) => a + b, BigInt(0));
      if (sum > totalBigInt) {
        console.error("Tier rewards sum exceeds total:", {
          sum: sum.toString(),
          totalBigInt: totalBigInt.toString(),
          difference: (sum - totalBigInt).toString(),
          rewards: tierRewardsBigInt.map(r => r.toString()),
        });
        alert(`Error: Rewards sum (${formatUnits(sum, token.decimals)}) exceeds total pool (${formatUnits(totalBigInt, token.decimals)}). Please try again.`);
        return;
      }
      if (sum < totalBigInt) {
        // This is okay - contract accepts amount >= sum, but log it
        console.warn("Rewards sum is less than total (this is acceptable):", {
          sum: sum.toString(),
          totalBigInt: totalBigInt.toString(),
        });
      }

      // Final validation before sending
      const rewardsSum = tierRewardsBigInt.reduce((a, b) => a + b, BigInt(0));
      const amountToSend = selectedToken === "native" ? BigInt(0) : totalBigInt;
      
      console.log("Creating tiered quiz with:", {
        answerHash,
        tokenTypeIndex,
        amount: amountToSend.toString(),
        rewards: tierRewardsBigInt.map(r => r.toString()),
        rewardsSum: rewardsSum.toString(),
        totalBigInt: totalBigInt.toString(),
        expiry,
        value: selectedToken === "native" ? totalBigInt.toString() : "0",
        isNative: selectedToken === "native",
      });

      // For ERC20, ensure amount >= sum of rewards (contract requirement)
      if (selectedToken !== "native" && amountToSend < rewardsSum) {
        alert(`Error: Amount (${formatUnits(amountToSend, token.decimals)}) is less than sum of rewards (${formatUnits(rewardsSum, token.decimals)}). This should not happen.`);
        return;
      }

      writeContract({
        address: contractAddress as `0x${string}`,
        abi: QUIZ_REWARD_ABI,
        functionName: "createTieredQuiz",
        args: [
          answerHash,
          tokenTypeIndex,
          amountToSend,
          tierRewardsBigInt,
          BigInt(expiry),
        ],
        value: selectedToken === "native" ? totalBigInt : BigInt(0),
      });
    } else {
      // Equal split quiz (existing logic)
      const parsedReward = parseUnits(rewardPerWinner, token.decimals);
      if (parsedReward === BigInt(0)) {
        alert("Error: Reward amount is too small. Please increase the reward per winner.");
        return;
      }
      const totalAmount = parsedReward * BigInt(maxWinners);

      writeContract({
        address: contractAddress as `0x${string}`,
        abi: QUIZ_REWARD_ABI,
        functionName: "createQuiz",
        args: [
          answerHash,
          tokenTypeIndex,
          selectedToken === "native" ? BigInt(0) : totalAmount,
          parsedReward,
          BigInt(parseInt(maxWinners)),
          BigInt(expiry),
        ],
        value: selectedToken === "native" ? totalAmount : BigInt(0),
      });
    }
  };

  const totalReward = isTierMode
    ? parseFloat(totalPool || "0")
    : parseFloat(rewardPerWinner || "0") * parseInt(maxWinners || "0");

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Contract Status */}
      {!contractAddress && (
        <div className="p-4 bg-yellow-100 text-yellow-800 rounded-xl">
          <p className="font-medium">Contract not deployed yet</p>
          <p className="text-sm">Run `pnpm deploy` in packages/evm first</p>
        </div>
      )}
      {contractAddress && quizCounter === undefined && (
        <div className="p-4 bg-red-100 text-red-800 rounded-xl">
          <p className="font-medium">Warning: Cannot verify contract</p>
          <p className="text-sm">Contract address: {contractAddress}</p>
          <p className="text-sm">Please verify the contract is deployed at this address</p>
        </div>
      )}
      {/* Token Selector */}
      <TokenSelector
        chain={chain}
        selectedToken={selectedToken}
        onSelectToken={setSelectedToken}
      />

      {/* Secret Sentence */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Secret Sentence (Answer)
        </label>
        <textarea
          value={sentence}
          onChange={(e) => handleSentenceChange(e.target.value)}
          placeholder="Enter a sentence that participants need to reconstruct..."
          className="lucky-input min-h-[80px]"
          required
        />
        <p className="text-xs text-gray-500 mt-1">
          Words will be shuffled for participants to reorder
        </p>
      </div>

      {/* Preview */}
      {quizPreview.length > 0 && (
        <div className="p-4 bg-yellow-50 rounded-xl">
          <p className="text-sm font-medium text-gray-700 mb-2">
            Preview (shuffled words):
          </p>
          <div className="flex flex-wrap gap-2">
            {quizPreview.map((word, i) => (
              <span key={i} className="word-chip">
                {word}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Reward Mode Toggle */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Reward Mode
        </label>
        <div className="flex rounded-xl overflow-hidden border border-gray-200">
          <button
            type="button"
            onClick={() => setIsTierMode(false)}
            className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
              !isTierMode
                ? "bg-red-600 text-white"
                : "bg-gray-50 text-gray-600 hover:bg-gray-100"
            }`}
          >
            Equal Split
          </button>
          <button
            type="button"
            onClick={() => setIsTierMode(true)}
            className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
              isTierMode
                ? "bg-red-600 text-white"
                : "bg-gray-50 text-gray-600 hover:bg-gray-100"
            }`}
          >
            Tier Mode
          </button>
        </div>
        {isTierMode && (
          <p className="text-xs text-gray-500 mt-1">
            Earlier solvers earn higher rewards (linear decay)
          </p>
        )}
      </div>

      {/* Reward Input — differs by mode */}
      {isTierMode ? (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Total Reward Pool
          </label>
          <div className="relative">
            <input
              type="number"
              step="any"
              value={totalPool}
              onChange={(e) => setTotalPool(e.target.value)}
              placeholder="0.0"
              className="lucky-input pr-16"
              required
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 font-medium">
              {chain.tokens[selectedToken].symbol}
            </span>
          </div>
        </div>
      ) : (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Reward per Winner
          </label>
          <div className="relative">
            <input
              type="number"
              step="any"
              value={rewardPerWinner}
              onChange={(e) => setRewardPerWinner(e.target.value)}
              placeholder="0.0"
              className="lucky-input pr-16"
              required
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 font-medium">
              {chain.tokens[selectedToken].symbol}
            </span>
          </div>
        </div>
      )}

      {/* Max Winners */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          {isTierMode ? "Number of Tiers (Winners)" : "Maximum Winners"}
        </label>
        <input
          type="number"
          value={maxWinners}
          onChange={(e) => setMaxWinners(e.target.value)}
          min="1"
          max="100"
          className="lucky-input"
          required
        />
      </div>

      {/* Tier Breakdown Preview */}
      {isTierMode && tierBreakdown.length > 0 && (
        <div className="p-4 bg-yellow-50 rounded-xl">
          <p className="text-sm font-medium text-gray-700 mb-2">
            Tier Breakdown:
          </p>
          <div className="space-y-1">
            {tierBreakdown.map((amount, i) => (
              <div key={i} className="flex justify-between text-sm">
                <span className="text-gray-600">
                  {i === 0 ? "1st" : i === 1 ? "2nd" : i === 2 ? "3rd" : `${i + 1}th`} place
                </span>
                <span className={`font-medium ${i === 0 ? "text-yellow-600" : "text-gray-700"}`}>
                  {amount.toFixed(6)} {chain.tokens[selectedToken].symbol}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Total Cost */}
      <div className="p-4 bg-red-50 rounded-xl">
        <div className="flex justify-between text-sm">
          <span className="text-gray-600">Total Reward Pool:</span>
          <span className="font-bold text-red-600">
            {totalReward.toFixed(6)} {chain.tokens[selectedToken].symbol}
          </span>
        </div>
      </div>

      {/* Expiry */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Expiry (hours until refund available)
        </label>
        <input
          type="number"
          value={expiryHours}
          onChange={(e) => setExpiryHours(e.target.value)}
          min="1"
          max="720"
          className="lucky-input"
        />
      </div>

      {/* Approval Button for ERC20 tokens */}
      {isConnected && needsApproval && selectedToken !== "native" && (
        <button
          type="button"
          onClick={handleApprove}
          disabled={isApproving || isApprovingTx || !contractAddress}
          className="lucky-button w-full bg-yellow-600 hover:bg-yellow-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isApproving || isApprovingTx ? "Approving..." : `Approve ${chain.tokens[selectedToken].symbol}`}
        </button>
      )}

      {/* Submit */}
      {isConnected ? (
        <button
          type="submit"
          disabled={isPending || isConfirming || !contractAddress || needsApproval}
          className="lucky-button w-full disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isPending
            ? "Confirm in Wallet..."
            : isConfirming
            ? "Creating..."
            : "Create Quiz Challenge 🎯"}
        </button>
      ) : (
        <p className="text-center text-gray-500">
          Please connect your wallet to continue
        </p>
      )}

      {/* Success with Shareable Link */}
      {isSuccess && shareableLink && (
        <div className="p-4 bg-green-100 rounded-xl space-y-3">
          <p className="text-green-800 font-medium">
            Quiz created successfully!
          </p>
          <a 
            href={`${chain.blockExplorer}/tx/${hash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-green-700 underline block"
          >
            View on BaseScan →
          </a>
          <div>
            <p className="text-sm text-gray-600 mb-1">Share this link:</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={shareableLink}
                readOnly
                className="flex-1 px-3 py-2 bg-white rounded-lg text-sm border"
              />
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(shareableLink)}
                className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700"
              >
                Copy
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-100 text-red-800 rounded-xl">
          <p className="font-medium mb-2">Transaction Error:</p>
          <p className="text-sm mb-2">{error.message || error.shortMessage || String(error)}</p>
          {error.message?.includes("1002") || error.message?.includes("execution reverted") ? (
            <div className="text-xs mt-2 space-y-1">
              <p><strong>Possible causes:</strong></p>
              <ul className="list-disc list-inside ml-2">
                <li>Contract validation failed - check all requirements</li>
                <li>Insufficient ETH balance (need {selectedToken === "native" ? totalReward.toFixed(6) : "0"} ETH + gas)</li>
                <li>Invalid contract state or deployment</li>
                <li>Contract deployed with invalid token addresses</li>
              </ul>
              <p className="mt-2"><strong>Contract:</strong> {contractAddress}</p>
              {selectedToken === "native" && (
                <p><strong>ETH Required:</strong> {totalReward.toFixed(6)} ETH</p>
              )}
            </div>
          ) : null}
        </div>
      )}
    </form>
  );
}
