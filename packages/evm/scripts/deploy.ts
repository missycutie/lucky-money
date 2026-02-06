import { ethers, network } from "hardhat";

// Base Mainnet token addresses
const BASE_TOKENS = {
  usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  usdt: "0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2",
};

// For local testing
const LOCAL_TOKENS = {
  usdc: "0x0000000000000000000000000000000000000001",
  usdt: "0x0000000000000000000000000000000000000002",
};

async function main() {
  const networkName = network.name;
  console.log(`\n🚀 Deploying Lucky Money to ${networkName}...\n`);

  // Use Base tokens for mainnet, local tokens for testing
  const tokens = networkName === "base" ? BASE_TOKENS : LOCAL_TOKENS;

  const [deployer] = await ethers.getSigners();
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance: ${ethers.formatEther(balance)} ETH\n`);

  // Deploy LuckyMoney
  console.log("Deploying LuckyMoney...");
  const LuckyMoney = await ethers.getContractFactory("LuckyMoney");
  const luckyMoney = await LuckyMoney.deploy(tokens.usdc, tokens.usdt);
  await luckyMoney.waitForDeployment();
  const luckyMoneyAddress = await luckyMoney.getAddress();
  console.log(`✅ LuckyMoney deployed to: ${luckyMoneyAddress}`);

  // Deploy QuizReward
  console.log("\nDeploying QuizReward...");
  const QuizReward = await ethers.getContractFactory("QuizReward");
  const quizReward = await QuizReward.deploy(tokens.usdc, tokens.usdt);
  await quizReward.waitForDeployment();
  const quizRewardAddress = await quizReward.getAddress();
  console.log(`✅ QuizReward deployed to: ${quizRewardAddress}`);

  console.log("\n========================================");
  console.log("       DEPLOYMENT SUMMARY (Base)        ");
  console.log("========================================");
  console.log(`LuckyMoney:  ${luckyMoneyAddress}`);
  console.log(`QuizReward:  ${quizRewardAddress}`);
  console.log(`USDC:        ${tokens.usdc}`);
  console.log(`USDT:        ${tokens.usdt}`);
  console.log("========================================");
  console.log("\n📝 Add these addresses to your frontend .env.local:");
  console.log(`NEXT_PUBLIC_LUCKY_MONEY_ADDRESS=${luckyMoneyAddress}`);
  console.log(`NEXT_PUBLIC_QUIZ_REWARD_ADDRESS=${quizRewardAddress}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
