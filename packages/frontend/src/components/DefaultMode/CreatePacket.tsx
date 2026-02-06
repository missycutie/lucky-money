"use client";

import { useState, useEffect } from "react";
import { useAccount, useWriteContract, useWaitForTransactionReceipt, useReadContract } from "wagmi";
import { parseUnits, decodeEventLog } from "viem";
import { ChainConfig, TokenType } from "@/config/chains";
import { generateRandomAmounts } from "@/utils/randomAmounts";
import { TokenSelector } from "@/components/TokenSelector";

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

// ABI for LuckyMoney contract
const LUCKY_MONEY_ABI = [
  {
    name: "createPacket",
    type: "function",
    stateMutability: "payable",
    inputs: [
      { name: "tokenType", type: "uint8" },
      { name: "amount", type: "uint256" },
      { name: "recipients", type: "address[]" },
      { name: "amounts", type: "uint256[]" },
      { name: "isRandomSplit", type: "bool" },
      { name: "expiry", type: "uint256" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "PacketCreated",
    type: "event",
    inputs: [
      { name: "packetId", type: "uint256", indexed: true },
      { name: "creator", type: "address", indexed: true },
      { name: "tokenType", type: "uint8", indexed: false },
      { name: "totalAmount", type: "uint256", indexed: false },
      { name: "recipientCount", type: "uint256", indexed: false },
      { name: "isRandomSplit", type: "bool", indexed: false },
      { name: "expiry", type: "uint256", indexed: false },
    ],
  },
] as const;

interface CreatePacketProps {
  chain: ChainConfig;
}

export function CreatePacket({ chain }: CreatePacketProps) {
  const { isConnected, address } = useAccount();
  const [selectedToken, setSelectedToken] = useState<TokenType>("native");
  const [amount, setAmount] = useState("");
  const [recipients, setRecipients] = useState("");
  const [isRandomSplit, setIsRandomSplit] = useState(false);
  const [expiryHours, setExpiryHours] = useState("24");
  const [needsApproval, setNeedsApproval] = useState(false);
  const [isApproving, setIsApproving] = useState(false);

  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { data: receipt, isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });
  const [packetId, setPacketId] = useState<bigint | null>(null);

  const contractAddress = chain.contracts.luckyMoney;
  const tokenAddress = selectedToken !== "native" ? chain.tokens[selectedToken].address : undefined;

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

  // Check if approval is needed
  useEffect(() => {
    if (selectedToken !== "native" && amount && allowance !== undefined && tokenAddress) {
      const token = chain.tokens[selectedToken];
      const parsedAmount = parseUnits(amount, token.decimals);
      setNeedsApproval(allowance < parsedAmount);
    } else {
      setNeedsApproval(false);
    }
  }, [allowance, amount, selectedToken, tokenAddress, chain.tokens]);

  // Extract packet ID from transaction receipt
  useEffect(() => {
    if (receipt && contractAddress) {
      const eventSignature = "0x19c14a2e23175210e1542dd837fd3d6380aafdd1febbcc0136a20eeb47b8372b"; // PacketCreated event signature
      const log = receipt.logs.find(
        (log) => log.address.toLowerCase() === contractAddress.toLowerCase() && 
        log.topics[0] === eventSignature
      );
      
      if (log) {
        try {
          const decoded = decodeEventLog({
            abi: LUCKY_MONEY_ABI,
            eventName: "PacketCreated",
            data: log.data,
            topics: log.topics,
          });
          setPacketId(decoded.args.packetId);
        } catch (err) {
          console.error("Error decoding event:", err);
        }
      }
    }
  }, [receipt, contractAddress]);

  const handleApprove = async () => {
    if (!tokenAddress || !contractAddress || !amount) return;

    setIsApproving(true);
    try {
      const token = chain.tokens[selectedToken];
      const parsedAmount = parseUnits(amount, token.decimals);
      
      await writeContract({
        address: tokenAddress as `0x${string}`,
        abi: ERC20_ABI,
        functionName: "approve",
        args: [contractAddress as `0x${string}`, parsedAmount],
      });
      // Wait a bit then refetch allowance
      setTimeout(() => {
        refetchAllowance();
        setIsApproving(false);
      }, 2000);
    } catch (err) {
      console.error("Error approving:", err);
      setIsApproving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!contractAddress) {
      alert("Contract not deployed yet. Please deploy first.");
      return;
    }

    if (needsApproval) {
      alert("Please approve the token first");
      return;
    }

    const recipientList = recipients
      .split(/[\n,]/)
      .map((addr) => addr.trim())
      .filter((addr) => addr.startsWith("0x") && addr.length === 42);

    if (recipientList.length === 0) {
      alert("Please enter valid recipient addresses");
      return;
    }

    const token = chain.tokens[selectedToken];
    const parsedAmount = parseUnits(amount, token.decimals);
    const expiry = Math.floor(Date.now() / 1000) + parseInt(expiryHours) * 3600;

    const tokenTypeIndex = selectedToken === "native" ? 0 : selectedToken === "usdc" ? 1 : 2;

    // Generate random amounts if random split, otherwise empty array
    const amountsArray = isRandomSplit
      ? generateRandomAmounts(parsedAmount, recipientList.length, token.decimals)
      : [];

    try {
      writeContract({
        address: contractAddress as `0x${string}`,
        abi: LUCKY_MONEY_ABI,
        functionName: "createPacket",
        args: [
          tokenTypeIndex,
          selectedToken === "native" ? BigInt(0) : parsedAmount,
          recipientList as `0x${string}`[],
          amountsArray,
          isRandomSplit,
          BigInt(expiry),
        ],
        value: selectedToken === "native" ? parsedAmount : BigInt(0),
      });
    } catch (err) {
      console.error("Error creating packet:", err);
    }
  };

  const recipientCount = recipients.split(/[\n,]/).filter((a) => a.trim().startsWith("0x")).length;
  const amountPerRecipient = recipientCount > 0 && amount 
    ? (parseFloat(amount) / recipientCount).toFixed(6) 
    : "0";

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Contract Status */}
      {!contractAddress && (
        <div className="p-4 bg-yellow-100 text-yellow-800 rounded-xl">
          <p className="font-medium">Contract not deployed yet</p>
          <p className="text-sm">Run `pnpm deploy` in packages/evm first</p>
        </div>
      )}

      {/* Token Selector */}
      <TokenSelector
        chain={chain}
        selectedToken={selectedToken}
        onSelectToken={setSelectedToken}
      />

      {/* Amount */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Total Amount
        </label>
        <div className="relative">
          <input
            type="number"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.0"
            className="lucky-input pr-16"
            required
          />
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 font-medium">
            {chain.tokens[selectedToken].symbol}
          </span>
        </div>
      </div>

      {/* Recipients */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Recipient Addresses
        </label>
        <textarea
          value={recipients}
          onChange={(e) => setRecipients(e.target.value)}
          placeholder="0x1234...&#10;0x5678...&#10;(one address per line or comma-separated)"
          className="lucky-input min-h-[120px] resize-y"
          required
        />
        <p className="text-xs text-gray-500 mt-1">
          {recipientCount} addresses entered
          {recipientCount > 0 && !isRandomSplit && amount && (
            <span> • {amountPerRecipient} {chain.tokens[selectedToken].symbol} each</span>
          )}
        </p>
      </div>

      {/* Split Type */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Distribution Type
        </label>
        <div className="flex gap-4">
          <button
            type="button"
            onClick={() => setIsRandomSplit(false)}
            className={`flex-1 py-3 px-4 rounded-xl font-medium transition-all ${
              !isRandomSplit
                ? "bg-red-600 text-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            Equal Split
          </button>
          <button
            type="button"
            onClick={() => setIsRandomSplit(true)}
            className={`flex-1 py-3 px-4 rounded-xl font-medium transition-all ${
              isRandomSplit
                ? "bg-red-600 text-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            Random Split 🎲
          </button>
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

      {/* Approval Notice */}
      {needsApproval && selectedToken !== "native" && (
        <div className="p-4 bg-yellow-100 text-yellow-800 rounded-xl space-y-3">
          <p className="font-medium">⚠️ Approval Required</p>
          <p className="text-sm">
            You need to approve the contract to spend your {chain.tokens[selectedToken].symbol} tokens before creating a packet.
          </p>
          <button
            type="button"
            onClick={handleApprove}
            disabled={isApproving || isPending}
            className="w-full py-2 px-4 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            {isApproving ? "Approving..." : `Approve ${chain.tokens[selectedToken].symbol}`}
          </button>
        </div>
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
            : needsApproval
            ? "Approve Token First"
            : "Create Lucky Money 🧧"}
        </button>
      ) : (
        <p className="text-center text-gray-500">
          Please connect your wallet to continue
        </p>
      )}

      {/* Status */}
      {isSuccess && hash && (
        <div className="p-4 bg-green-100 text-green-800 rounded-xl space-y-3">
          <p className="font-medium text-lg">🎉 Lucky Money created successfully!</p>
          
          {packetId !== null && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Packet ID: {packetId.toString()}</p>
              <div className="bg-white rounded-lg p-3 space-y-2">
                <p className="text-xs font-medium text-gray-700">Share this link with participants:</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${typeof window !== 'undefined' ? window.location.origin : ''}/claim/${packetId}`}
                    className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded bg-gray-50"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const claimUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/claim/${packetId}`;
                      navigator.clipboard.writeText(claimUrl);
                      alert("Claim link copied to clipboard!");
                    }}
                    className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 text-sm font-medium"
                  >
                    Copy
                  </button>
                </div>
              </div>
              <a 
                href={`/claim/${packetId}`}
                className="inline-block text-sm text-green-700 underline font-medium"
              >
                View Claim Page →
              </a>
            </div>
          )}
          
          <a 
            href={`${chain.blockExplorer}/tx/${hash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm underline block"
          >
            View Transaction on BaseScan →
          </a>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-100 text-red-800 rounded-xl">
          Error: {error.message.slice(0, 100)}
        </div>
      )}
    </form>
  );
}
