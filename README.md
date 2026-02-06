# Lucky Money - Web3 Red Packet & Quiz DApp

A Web3 DApp for distributing crypto via "red packets" and quiz-based games on **Base** network.

## Features

### Default Mode (Lucky Money)
- Select token (ETH, USDC, USDT)
- Input recipient addresses
- Choose distribution type:
  - **Equal Split**: Each recipient gets the same amount
  - **Random Split**: Randomized amounts that sum to total
- Expiry-based refund mechanism

### Quiz Mode
- Creator enters a secret sentence
- Words are shuffled automatically
- Set reward pool and max winners
- Generate shareable link
- Participants rearrange words to claim rewards
- Anti-cheat: Rate limiting + one claim per address

## Supported Network

| Chain | Native Token | Tokens |
|-------|--------------|--------|
| Base | ETH | ETH, USDC, USDT |

## Project Structure

```
hackathon/
├── packages/
│   ├── evm/              # Solidity contracts (Hardhat)
│   │   ├── contracts/
│   │   │   ├── LuckyMoney.sol
│   │   │   └── QuizReward.sol
│   │   ├── scripts/deploy.ts
│   │   └── hardhat.config.ts
│   │
│   └── frontend/         # Next.js app
│       └── src/
│           ├── app/
│           ├── components/
│           ├── config/
│           └── utils/
│
├── package.json          # Monorepo root
└── pnpm-workspace.yaml
```

## Getting Started

### Prerequisites
- Node.js 18+
- npm (comes with Node.js)

### Installation

```bash
# Install EVM dependencies
cd packages/evm
npm install

# Install frontend dependencies
cd ../frontend
npm install

# Compile contracts
cd ../evm
npm run compile

# Run frontend
cd ../frontend
npm run dev
```

### Environment Setup

1. Copy example env files:
```bash
cp packages/evm/.env.example packages/evm/.env
cp packages/frontend/.env.example packages/frontend/.env.local
```

2. Edit `packages/evm/.env`:
```
PRIVATE_KEY=0x...  # Your deployer wallet private key
```

3. Edit `packages/frontend/.env.local`:
```
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=...  # Get from cloud.walletconnect.com
NEXT_PUBLIC_LUCKY_MONEY_ADDRESS=...       # After deployment
NEXT_PUBLIC_QUIZ_REWARD_ADDRESS=...       # After deployment
```

## Deployment

### Deploy to Base

```bash
cd packages/evm

# Make sure you have ETH on Base (~$0.50 worth)
npm run deploy
```

The script will output the contract addresses. Add them to your frontend `.env.local`.

## Smart Contracts

### LuckyMoney.sol
- `createPacket(tokenType, amount, recipients, isRandomSplit, expiry)` - Create a new packet
- `claim(packetId)` - Claim tokens (whitelisted recipients only)
- `refund(packetId)` - Refund unclaimed after expiry (creator only)

### QuizReward.sol
- `createQuiz(answerHash, tokenType, amount, rewardPerWinner, maxWinners, expiry)` - Create quiz
- `claimReward(quizId, submittedHash)` - Submit answer and claim reward
- `refund(quizId)` - Refund after expiry

## Security Features

1. **Reentrancy Protection**: OpenZeppelin ReentrancyGuard
2. **Rate Limiting**: 30-second cooldown between quiz attempts
3. **Hash-based Verification**: Answer stored as keccak256 hash with salt
4. **Expiry Mechanism**: Creator can refund unclaimed tokens after expiry
5. **Limited Tokens**: Only ETH, USDC, USDT supported

## Tech Stack

- **Smart Contracts**: Solidity 0.8.20, Hardhat, OpenZeppelin
- **Frontend**: Next.js 14, TypeScript, Tailwind CSS
- **Wallet**: RainbowKit + wagmi
- **Network**: Base (Coinbase L2)

## Cost Estimates

| Action | Estimated Cost |
|--------|----------------|
| Deploy contracts | ~$0.20 - $1.00 |
| Create packet | ~$0.01 - $0.05 |
| Claim tokens | ~$0.005 - $0.02 |
| Create quiz | ~$0.01 - $0.05 |
| Claim reward | ~$0.005 - $0.02 |

## License

MIT
