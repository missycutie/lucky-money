import { keccak256, toBytes, encodeAbiParameters, parseAbiParameters } from "viem";

/**
 * Normalize answer for consistent hashing
 * - Lowercase
 * - Trim whitespace
 * - Single spaces between words
 */
export function normalizeAnswer(answer: string): string {
  return answer
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Generate a random salt (32 bytes)
 */
export function generateSalt(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return "0x" + Array.from(array, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Hash answer with salt for EVM contracts
 * Uses keccak256(abi.encodePacked(normalizedAnswer, salt))
 */
export function hashAnswerEVM(answer: string, salt: string): `0x${string}` {
  const normalized = normalizeAnswer(answer);
  const encoded = encodeAbiParameters(
    parseAbiParameters("string, bytes32"),
    [normalized, salt as `0x${string}`]
  );
  return keccak256(encoded);
}

/**
 * Hash answer with salt for Solana programs
 * Returns a Uint8Array for Solana
 */
export function hashAnswerSolana(answer: string, salt: string): Uint8Array {
  const normalized = normalizeAnswer(answer);
  const hash = hashAnswerEVM(normalized, salt);
  // Convert hex to Uint8Array
  return toBytes(hash);
}

/**
 * Encode string to base64url (URL-safe base64)
 */
function base64UrlEncode(str: string): string {
  // Convert string to base64
  const base64 = btoa(unescape(encodeURIComponent(str)));
  // Convert to base64url: replace + with -, / with _, and remove padding =
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

/**
 * Decode base64url string
 */
function base64UrlDecode(str: string): string {
  // Convert base64url back to base64: replace - with +, _ with /
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  // Add padding if needed
  while (base64.length % 4) {
    base64 += "=";
  }
  // Decode from base64
  try {
    return decodeURIComponent(escape(atob(base64)));
  } catch {
    throw new Error("Invalid base64url string");
  }
}

/**
 * Encode quiz data for shareable link
 */
export function encodeQuizLink(data: {
  quizId: string;
  chainId: string;
  words: string[];
  salt: string;
  isTierMode?: boolean;
}): string {
  const json = JSON.stringify(data);
  return base64UrlEncode(json);
}

/**
 * Decode quiz data from shareable link
 */
export function decodeQuizLink(encoded: string): {
  quizId: string;
  chainId: string;
  words: string[];
  salt: string;
  isTierMode?: boolean;
} | null {
  try {
    const json = base64UrlDecode(encoded);
    return JSON.parse(json);
  } catch {
    return null;
  }
}
