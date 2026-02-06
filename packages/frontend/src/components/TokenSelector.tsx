"use client";

import { ChainConfig, TokenType } from "@/config/chains";

interface TokenSelectorProps {
  chain: ChainConfig;
  selectedToken: TokenType;
  onSelectToken: (token: TokenType) => void;
}

export function TokenSelector({
  chain,
  selectedToken,
  onSelectToken,
}: TokenSelectorProps) {
  const tokens: TokenType[] = ["native", "usdc", "usdt"];

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">
        Select Token
      </label>
      <div className="flex gap-2">
        {tokens.map((tokenType) => {
          const token = chain.tokens[tokenType];
          return (
            <button
              key={tokenType}
              onClick={() => onSelectToken(tokenType)}
              className={`
                flex-1 py-3 px-4 rounded-xl font-medium transition-all
                ${
                  selectedToken === tokenType
                    ? "bg-red-600 text-white shadow-md"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }
              `}
            >
              {token.symbol}
            </button>
          );
        })}
      </div>
    </div>
  );
}
