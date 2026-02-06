"use client";

import { getDefaultConfig, RainbowKitProvider } from "@rainbow-me/rainbowkit";
import { WagmiProvider } from "wagmi";
import { base } from "wagmi/chains";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@rainbow-me/rainbowkit/styles.css";

// Custom Base chain with Alchemy RPC to avoid rate limiting
const baseAlchemy = {
  ...base,
  rpcUrls: {
    ...base.rpcUrls,
    default: {
      http: ["https://base-mainnet.g.alchemy.com/v2/Lu9sZbu5KDYvQDF8oxsmX"],
    },
  },
} as unknown as typeof base;

const config = getDefaultConfig({
  appName: "Lucky Money",
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "demo",
  chains: [baseAlchemy],
  ssr: true,
});

const queryClient = new QueryClient();

export function EVMProvider({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider>{children}</RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
