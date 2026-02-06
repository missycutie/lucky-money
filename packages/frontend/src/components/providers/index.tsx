"use client";

import { EVMProvider } from "./EVMProvider";

export function Providers({ children }: { children: React.ReactNode }) {
  return <EVMProvider>{children}</EVMProvider>;
}
