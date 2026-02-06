/**
 * Generate random amounts that sum to exactly totalAmount
 * Uses weighted random distribution
 */
export function generateRandomAmounts(
  totalAmount: bigint,
  recipientCount: number,
  decimals: number
): bigint[] {
  if (recipientCount === 0) return [];
  if (recipientCount === 1) return [totalAmount];

  const amounts: bigint[] = [];
  let remaining = totalAmount;
  
  // Calculate minimum amount per recipient (1% of total, but at least 1 unit)
  const minAmountPerRecipient = totalAmount / BigInt(recipientCount * 100);
  const minAmount = minAmountPerRecipient > BigInt(0) 
    ? minAmountPerRecipient 
    : BigInt(1);

  // Generate random amounts for all but the last recipient
  for (let i = 0; i < recipientCount - 1; i++) {
    const remainingRecipients = recipientCount - i;
    const average = remaining / BigInt(remainingRecipients);
    
    // Ensure we don't leave too little for remaining recipients
    const minForRemaining = minAmount * BigInt(remainingRecipients - 1);
    const maxAllowed = remaining > minForRemaining 
      ? remaining - minForRemaining 
      : BigInt(0);
    
    // If maxAllowed is 0 or very small, just use minAmount
    if (maxAllowed <= minAmount) {
      amounts.push(minAmount);
      remaining -= minAmount;
      continue;
    }
    
    // Random amount between minAmount and maxAllowed
    // Use a weighted distribution favoring smaller amounts
    const range = maxAllowed - minAmount;
    
    // Generate random value (0 to 1) and square it to favor smaller amounts
    const randomFactor = Math.random() * Math.random();
    const randomOffset = BigInt(Math.floor(Number(range) * randomFactor));
    const amount = minAmount + randomOffset;
    
    amounts.push(amount);
    remaining -= amount;
  }

  // Last recipient gets the remainder to ensure exact sum
  amounts.push(remaining > BigInt(0) ? remaining : minAmount);

  return amounts;
}
