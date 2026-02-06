// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title LuckyMoney
 * @notice Red packet distribution contract supporting Native, USDC, and USDT tokens
 * @dev Supports equal and random split distribution modes
 */
contract LuckyMoney is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum TokenType { NATIVE, USDC, USDT }

    struct Packet {
        address creator;
        TokenType tokenType;
        uint256 totalAmount;
        uint256 amountPerRecipient;
        uint256 remainingAmount;
        uint256 claimedCount;
        uint256 expiry;
        bool isRandomSplit;
        bool exists;
    }

    // Immutable token addresses (set per-chain at deployment)
    address public immutable USDC;
    address public immutable USDT;

    // Packet storage
    uint256 public packetCounter;
    mapping(uint256 => Packet) public packets;
    mapping(uint256 => address[]) public packetRecipients;
    mapping(uint256 => mapping(address => bool)) public hasClaimed;
    mapping(uint256 => mapping(address => bool)) public isRecipient;
    // Store pre-calculated amounts for random split (packetId => recipient => amount)
    mapping(uint256 => mapping(address => uint256)) public recipientAmounts;

    // Events
    event PacketCreated(
        uint256 indexed packetId,
        address indexed creator,
        TokenType tokenType,
        uint256 totalAmount,
        uint256 recipientCount,
        bool isRandomSplit,
        uint256 expiry
    );
    event PacketClaimed(uint256 indexed packetId, address indexed recipient, uint256 amount);
    event PacketRefunded(uint256 indexed packetId, address indexed creator, uint256 amount);

    constructor(address _usdc, address _usdt) {
        USDC = _usdc;
        USDT = _usdt;
    }

    /**
     * @notice Create a new red packet for distribution
     * @param tokenType The type of token (NATIVE, USDC, or USDT)
     * @param amount Total amount to distribute (ignored for NATIVE, use msg.value)
     * @param recipients Array of recipient addresses
     * @param amounts Array of amounts per recipient (required if isRandomSplit, must match recipients length)
     * @param isRandomSplit If true, amounts are randomized; if false, equal split
     * @param expiry Timestamp when creator can refund unclaimed amounts
     */
    function createPacket(
        TokenType tokenType,
        uint256 amount,
        address[] calldata recipients,
        uint256[] calldata amounts,
        bool isRandomSplit,
        uint256 expiry
    ) external payable nonReentrant returns (uint256) {
        require(recipients.length > 0, "No recipients");
        require(recipients.length <= 100, "Too many recipients");
        require(expiry > block.timestamp, "Expiry must be in future");

        uint256 totalAmount;
        
        if (tokenType == TokenType.NATIVE) {
            require(msg.value > 0, "No ETH sent");
            totalAmount = msg.value;
        } else {
            require(amount > 0, "Amount must be > 0");
            totalAmount = amount;
            address tokenAddress = tokenType == TokenType.USDC ? USDC : USDT;
            IERC20(tokenAddress).safeTransferFrom(msg.sender, address(this), amount);
        }

        // Validate amounts array for random split
        if (isRandomSplit) {
            require(amounts.length == recipients.length, "Amounts length mismatch");
            uint256 sum = 0;
            for (uint256 i = 0; i < amounts.length; i++) {
                require(amounts[i] > 0, "Amount must be > 0");
                sum += amounts[i];
            }
            require(sum == totalAmount, "Amounts sum mismatch");
        }

        uint256 packetId = ++packetCounter;
        
        packets[packetId] = Packet({
            creator: msg.sender,
            tokenType: tokenType,
            totalAmount: totalAmount,
            amountPerRecipient: isRandomSplit ? 0 : totalAmount / recipients.length,
            remainingAmount: totalAmount,
            claimedCount: 0,
            expiry: expiry,
            isRandomSplit: isRandomSplit,
            exists: true
        });

        packetRecipients[packetId] = recipients;
        
        for (uint256 i = 0; i < recipients.length; i++) {
            isRecipient[packetId][recipients[i]] = true;
            // Store pre-calculated amounts for random split
            if (isRandomSplit) {
                recipientAmounts[packetId][recipients[i]] = amounts[i];
            }
        }

        emit PacketCreated(
            packetId,
            msg.sender,
            tokenType,
            totalAmount,
            recipients.length,
            isRandomSplit,
            expiry
        );

        return packetId;
    }

    /**
     * @notice Claim tokens from a packet
     * @param packetId The ID of the packet to claim from
     */
    function claim(uint256 packetId) external nonReentrant {
        Packet storage packet = packets[packetId];
        
        require(packet.exists, "Packet does not exist");
        require(isRecipient[packetId][msg.sender], "Not a recipient");
        require(!hasClaimed[packetId][msg.sender], "Already claimed");
        require(packet.remainingAmount > 0, "No funds remaining");

        hasClaimed[packetId][msg.sender] = true;
        packet.claimedCount++;

        uint256 claimAmount;
        
        if (packet.isRandomSplit) {
            // Use pre-calculated amount from frontend
            claimAmount = recipientAmounts[packetId][msg.sender];
            require(claimAmount > 0, "Amount not set");
        } else {
            // Equal split
            claimAmount = packet.amountPerRecipient;
            
            // Last recipient gets remaining (handles rounding)
            uint256 remainingRecipients = packetRecipients[packetId].length - packet.claimedCount + 1;
            if (remainingRecipients == 1) {
                claimAmount = packet.remainingAmount;
            }
        }

        packet.remainingAmount -= claimAmount;
        
        _transfer(packet.tokenType, msg.sender, claimAmount);

        emit PacketClaimed(packetId, msg.sender, claimAmount);
    }

    /**
     * @notice Refund unclaimed tokens after expiry
     * @param packetId The ID of the packet to refund
     */
    function refund(uint256 packetId) external nonReentrant {
        Packet storage packet = packets[packetId];
        
        require(packet.exists, "Packet does not exist");
        require(packet.creator == msg.sender, "Not the creator");
        require(block.timestamp >= packet.expiry, "Not expired yet");
        require(packet.remainingAmount > 0, "No funds to refund");

        uint256 refundAmount = packet.remainingAmount;
        packet.remainingAmount = 0;

        _transfer(packet.tokenType, msg.sender, refundAmount);

        emit PacketRefunded(packetId, msg.sender, refundAmount);
    }

    /**
     * @notice Get packet recipients
     */
    function getRecipients(uint256 packetId) external view returns (address[] memory) {
        return packetRecipients[packetId];
    }

    /**
     * @notice Check if user can claim from a packet
     */
    function canClaim(uint256 packetId, address user) external view returns (bool) {
        Packet storage packet = packets[packetId];
        return packet.exists && 
               isRecipient[packetId][user] && 
               !hasClaimed[packetId][user] && 
               packet.remainingAmount > 0;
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
