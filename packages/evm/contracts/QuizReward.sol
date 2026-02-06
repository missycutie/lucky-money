// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title QuizReward
 * @notice Quiz-based reward distribution with hash verification
 * @dev Answer is verified by comparing keccak256 hash
 */
contract QuizReward is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum TokenType { NATIVE, USDC, USDT }

    struct Quiz {
        address creator;
        bytes32 answerHash;
        TokenType tokenType;
        uint256 rewardPerWinner;
        uint256 maxWinners;
        uint256 winnersCount;
        uint256 remainingRewards;
        uint256 expiry;
        bool exists;
        bool isTierMode;
    }

    // Immutable token addresses (set per-chain at deployment)
    address public immutable USDC;
    address public immutable USDT;

    // Anti-cheat: Rate limiting
    uint256 public constant ATTEMPT_COOLDOWN = 30 seconds;
    mapping(address => uint256) public lastAttempt;

    // Quiz storage
    uint256 public quizCounter;
    mapping(uint256 => Quiz) public quizzes;
    mapping(uint256 => mapping(address => bool)) public hasWon;
    mapping(uint256 => address[]) public quizWinners;
    mapping(uint256 => uint256[]) public tierRewardsMap;

    // Events
    event QuizCreated(
        uint256 indexed quizId,
        address indexed creator,
        TokenType tokenType,
        uint256 rewardPerWinner,
        uint256 maxWinners,
        uint256 expiry,
        bool isTierMode
    );
    event RewardClaimed(uint256 indexed quizId, address indexed winner, uint256 amount);
    event QuizRefunded(uint256 indexed quizId, address indexed creator, uint256 amount);

    constructor(address _usdc, address _usdt) {
        USDC = _usdc;
        USDT = _usdt;
    }

    /**
     * @notice Create a new quiz with rewards
     * @param answerHash keccak256 hash of (normalized_answer + salt)
     * @param tokenType The type of token for rewards
     * @param amount Total reward pool (ignored for NATIVE, use msg.value)
     * @param rewardPerWinner Amount each winner receives
     * @param maxWinners Maximum number of winners
     * @param expiry Timestamp when creator can refund unclaimed rewards
     */
    function createQuiz(
        bytes32 answerHash,
        TokenType tokenType,
        uint256 amount,
        uint256 rewardPerWinner,
        uint256 maxWinners,
        uint256 expiry
    ) external payable nonReentrant returns (uint256) {
        require(answerHash != bytes32(0), "Invalid answer hash");
        require(maxWinners > 0, "Must have at least 1 winner");
        require(rewardPerWinner > 0, "Reward must be > 0");
        require(expiry > block.timestamp, "Expiry must be in future");

        uint256 totalRequired = rewardPerWinner * maxWinners;
        uint256 totalAmount;

        if (tokenType == TokenType.NATIVE) {
            require(msg.value >= totalRequired, "Insufficient ETH");
            totalAmount = msg.value;
        } else {
            require(amount >= totalRequired, "Insufficient amount");
            totalAmount = amount;
            address tokenAddress = tokenType == TokenType.USDC ? USDC : USDT;
            IERC20(tokenAddress).safeTransferFrom(msg.sender, address(this), amount);
        }

        uint256 quizId = ++quizCounter;

        quizzes[quizId] = Quiz({
            creator: msg.sender,
            answerHash: answerHash,
            tokenType: tokenType,
            rewardPerWinner: rewardPerWinner,
            maxWinners: maxWinners,
            winnersCount: 0,
            remainingRewards: totalAmount,
            expiry: expiry,
            exists: true,
            isTierMode: false
        });

        emit QuizCreated(
            quizId,
            msg.sender,
            tokenType,
            rewardPerWinner,
            maxWinners,
            expiry,
            false
        );

        return quizId;
    }

    /**
     * @notice Submit answer and claim reward if correct
     * @param quizId The ID of the quiz
     * @param submittedHash The hash of (user's_answer + salt) computed off-chain
     */
    function claimReward(uint256 quizId, bytes32 submittedHash) external nonReentrant {
        Quiz storage quiz = quizzes[quizId];
        
        require(quiz.exists, "Quiz does not exist");
        require(!hasWon[quizId][msg.sender], "Already won");
        require(quiz.winnersCount < quiz.maxWinners, "Max winners reached");
        require(block.timestamp < quiz.expiry, "Quiz expired");

        // Determine reward amount based on mode
        uint256 reward;
        if (quiz.isTierMode) {
            reward = tierRewardsMap[quizId][quiz.winnersCount];
        } else {
            reward = quiz.rewardPerWinner;
        }

        require(quiz.remainingRewards >= reward, "No rewards remaining");

        // Anti-cheat: Rate limiting
        require(
            block.timestamp >= lastAttempt[msg.sender] + ATTEMPT_COOLDOWN,
            "Please wait before trying again"
        );
        lastAttempt[msg.sender] = block.timestamp;

        // Verify answer hash matches
        require(submittedHash == quiz.answerHash, "Incorrect answer");

        hasWon[quizId][msg.sender] = true;
        quiz.winnersCount++;
        quiz.remainingRewards -= reward;
        quizWinners[quizId].push(msg.sender);

        _transfer(quiz.tokenType, msg.sender, reward);

        emit RewardClaimed(quizId, msg.sender, reward);
    }

    /**
     * @notice Refund unclaimed rewards after expiry
     * @param quizId The ID of the quiz to refund
     */
    function refund(uint256 quizId) external nonReentrant {
        Quiz storage quiz = quizzes[quizId];
        
        require(quiz.exists, "Quiz does not exist");
        require(quiz.creator == msg.sender, "Not the creator");
        require(block.timestamp >= quiz.expiry, "Not expired yet");
        require(quiz.remainingRewards > 0, "No funds to refund");

        uint256 refundAmount = quiz.remainingRewards;
        quiz.remainingRewards = 0;

        _transfer(quiz.tokenType, msg.sender, refundAmount);

        emit QuizRefunded(quizId, msg.sender, refundAmount);
    }

    /**
     * @notice Get quiz winners
     */
    function getWinners(uint256 quizId) external view returns (address[] memory) {
        return quizWinners[quizId];
    }

    /**
     * @notice Check if user can attempt quiz
     */
    function canAttempt(uint256 quizId, address user) external view returns (bool canTry, uint256 waitTime) {
        Quiz storage quiz = quizzes[quizId];
        
        if (!quiz.exists || hasWon[quizId][user] || quiz.winnersCount >= quiz.maxWinners) {
            return (false, 0);
        }

        if (block.timestamp < lastAttempt[user] + ATTEMPT_COOLDOWN) {
            return (false, lastAttempt[user] + ATTEMPT_COOLDOWN - block.timestamp);
        }

        return (true, 0);
    }

    /**
     * @notice Create a tiered quiz where earlier solvers get higher rewards
     * @param answerHash keccak256 hash of (normalized_answer + salt)
     * @param tokenType The type of token for rewards
     * @param amount Total reward pool (ignored for NATIVE, use msg.value)
     * @param rewards Array of reward amounts per position (descending order)
     * @param expiry Timestamp when creator can refund unclaimed rewards
     */
    function createTieredQuiz(
        bytes32 answerHash,
        TokenType tokenType,
        uint256 amount,
        uint256[] calldata rewards,
        uint256 expiry
    ) external payable nonReentrant returns (uint256) {
        require(answerHash != bytes32(0), "Invalid answer hash");
        require(rewards.length > 0, "Must have at least 1 tier");
        require(rewards.length <= 100, "Too many tiers");
        require(expiry > block.timestamp, "Expiry must be in future");

        // Validate descending order and compute total
        uint256 totalRequired = 0;
        for (uint256 i = 0; i < rewards.length; i++) {
            require(rewards[i] > 0, "Each tier reward must be > 0");
            if (i > 0) {
                require(rewards[i] <= rewards[i - 1], "Rewards must be in descending order");
            }
            totalRequired += rewards[i];
        }

        uint256 totalAmount;

        if (tokenType == TokenType.NATIVE) {
            require(msg.value >= totalRequired, "Insufficient ETH");
            totalAmount = msg.value;
        } else {
            require(amount >= totalRequired, "Insufficient amount");
            totalAmount = amount;
            address tokenAddress = tokenType == TokenType.USDC ? USDC : USDT;
            IERC20(tokenAddress).safeTransferFrom(msg.sender, address(this), amount);
        }

        uint256 quizId = ++quizCounter;

        quizzes[quizId] = Quiz({
            creator: msg.sender,
            answerHash: answerHash,
            tokenType: tokenType,
            rewardPerWinner: 0,
            maxWinners: rewards.length,
            winnersCount: 0,
            remainingRewards: totalAmount,
            expiry: expiry,
            exists: true,
            isTierMode: true
        });

        // Store tier rewards
        for (uint256 i = 0; i < rewards.length; i++) {
            tierRewardsMap[quizId].push(rewards[i]);
        }

        emit QuizCreated(
            quizId,
            msg.sender,
            tokenType,
            0,
            rewards.length,
            expiry,
            true
        );

        return quizId;
    }

    /**
     * @notice Get tier rewards for a quiz
     */
    function getTierRewards(uint256 quizId) external view returns (uint256[] memory) {
        return tierRewardsMap[quizId];
    }

    /**
     * @dev Internal transfer function
     */
    function _transfer(TokenType tokenType, address to, uint256 amount) internal {
        if (tokenType == TokenType.NATIVE) {
            (bool success, ) = to.call{value: amount}("");
            require(success, "ETH transfer failed");
        } else {
            address tokenAddress = tokenType == TokenType.USDC ? USDC : USDT;
            IERC20(tokenAddress).safeTransfer(to, amount);
        }
    }
}
