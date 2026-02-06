/**
 * Fisher-Yates shuffle algorithm
 * Returns a new shuffled array
 */
export function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Split sentence into words and shuffle
 */
export function shuffleWords(sentence: string): string[] {
  const words = sentence.trim().split(/\s+/);
  return shuffleArray(words);
}

/**
 * Check if shuffled order matches original
 */
export function checkAnswer(shuffledWords: string[], originalSentence: string): boolean {
  const originalWords = originalSentence.trim().toLowerCase().split(/\s+/);
  const userWords = shuffledWords.map((w) => w.toLowerCase());
  
  if (originalWords.length !== userWords.length) {
    return false;
  }
  
  return originalWords.every((word, i) => word === userWords[i]);
}

/**
 * Join words back into a sentence
 */
export function joinWords(words: string[]): string {
  return words.join(" ");
}
