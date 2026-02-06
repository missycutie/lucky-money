import { base } from "wagmi/chains";

export type TokenType = "native" | "usdc" | "usdt";

export interface TokenConfig {
  symbol: string;
  decimals: number;
  address?: string;
}

export interface ChainConfig {
  id: string;
  name: string;
  chainId: number;
  icon: string;
  tokens: Record<TokenType, TokenConfig>;
  contracts: {
    luckyMoney: string;
    quizReward: string;
  };
  rpcUrl: string;
  blockExplorer: string;
}

// Base Mainnet configuration
export const BASE_CHAIN: ChainConfig = {
  id: "base",
  name: "Base",
  chainId: 8453,
  icon: "🔵",
  rpcUrl: "https://mainnet.base.org",
  blockExplorer: "https://basescan.org",
  tokens: {
    native: { symbol: "ETH", decimals: 18 },
    usdc: {
      symbol: "USDC",
      decimals: 6,
      address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    },
    usdt: {
      symbol: "USDT",
      decimals: 6,
      address: "0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2",
    },
  },
  contracts: {
    // These will be filled after deployment
    luckyMoney: process.env.NEXT_PUBLIC_LUCKY_MONEY_ADDRESS || "",
    quizReward: process.env.NEXT_PUBLIC_QUIZ_REWARD_ADDRESS || "",
  },
};

// Export for compatibility
export const CHAINS: Record<string, ChainConfig> = {
  base: BASE_CHAIN,
};

// Wagmi chain config
export const WAGMI_CHAINS = [base] as const;
