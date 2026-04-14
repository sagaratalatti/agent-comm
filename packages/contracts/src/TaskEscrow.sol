// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/ITaskEscrow.sol";

contract TaskEscrow is ITaskEscrow, AccessControl, ReentrancyGuard {
    using SafeERC20 for IERC20;

    bytes32 public constant KEEPER_ROLE = keccak256("KEEPER_ROLE");
    bytes32 public constant ARBITER_ROLE = keccak256("ARBITER_ROLE");

    uint256 public constant PLATFORM_FEE_BPS = 500; // 5%
    uint256 public constant AUTO_RELEASE_DELAY = 48 hours;
    uint256 public constant BPS_DENOMINATOR = 10000;

    address public platformTreasury;
    mapping(address => bool) public whitelistedTokens;
    mapping(bytes32 => Escrow) public escrows;

    error EscrowAlreadyExists();
    error EscrowNotFound();
    error TokenNotWhitelisted();
    error InvalidAmount();
    error InvalidState();
    error NotRequester();
    error NotKeeperOrRequester();
    error AutoReleaseNotReady();
    error InvalidShares();

    constructor(address _treasury, address[] memory _tokens) {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(KEEPER_ROLE, msg.sender);
        _grantRole(ARBITER_ROLE, msg.sender);

        platformTreasury = _treasury;
        for (uint256 i = 0; i < _tokens.length; i++) {
            whitelistedTokens[_tokens[i]] = true;
        }
    }

    function createEscrow(
        bytes32 taskId,
        address token,
        uint256 amount,
        address performer
    ) external nonReentrant {
        if (escrows[taskId].amount != 0) revert EscrowAlreadyExists();
        if (!whitelistedTokens[token]) revert TokenNotWhitelisted();
        if (amount == 0) revert InvalidAmount();

        uint256 fee = (amount * PLATFORM_FEE_BPS) / BPS_DENOMINATOR;

        escrows[taskId] = Escrow({
            taskId: taskId,
            requester: msg.sender,
            performer: performer,
            token: token,
            amount: amount,
            platformFee: fee,
            state: EscrowState.Funded,
            createdAt: block.timestamp,
            deliveredAt: 0
        });

        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);

        emit EscrowCreated(taskId, msg.sender, performer, token, amount);
    }

    function release(bytes32 taskId) external nonReentrant {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.requester != msg.sender) revert NotRequester();
        if (e.state != EscrowState.Funded) revert InvalidState();

        _releaseInternal(e);
    }

    function autoRelease(bytes32 taskId) external nonReentrant onlyRole(KEEPER_ROLE) {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.state != EscrowState.Funded) revert InvalidState();
        if (e.deliveredAt == 0 || block.timestamp < e.deliveredAt + AUTO_RELEASE_DELAY) {
            revert AutoReleaseNotReady();
        }

        _releaseInternal(e);
    }

    function refund(bytes32 taskId) external nonReentrant {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.requester != msg.sender && !hasRole(KEEPER_ROLE, msg.sender)) revert NotKeeperOrRequester();
        if (e.state != EscrowState.Funded) revert InvalidState();

        e.state = EscrowState.Refunded;
        IERC20(e.token).safeTransfer(e.requester, e.amount);

        emit EscrowRefunded(taskId, e.amount);
    }

    function cancelWithPartialRefund(bytes32 taskId) external nonReentrant {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.requester != msg.sender) revert NotRequester();
        if (e.state != EscrowState.Funded) revert InvalidState();

        e.state = EscrowState.Refunded;

        uint256 performerShare = e.amount / 10; // 10%
        uint256 requesterShare = e.amount - performerShare; // 90%

        IERC20(e.token).safeTransfer(e.requester, requesterShare);
        IERC20(e.token).safeTransfer(e.performer, performerShare);

        emit EscrowRefunded(taskId, requesterShare);
    }

    function dispute(bytes32 taskId) external nonReentrant {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.requester != msg.sender) revert NotRequester();
        if (e.state != EscrowState.Funded) revert InvalidState();

        e.state = EscrowState.Disputed;

        emit EscrowDisputed(taskId);
    }

    function resolveDispute(
        bytes32 taskId,
        uint256 requesterShare,
        uint256 performerShare
    ) external nonReentrant onlyRole(ARBITER_ROLE) {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.state != EscrowState.Disputed) revert InvalidState();
        if (requesterShare + performerShare != e.amount) revert InvalidShares();

        e.state = EscrowState.Resolved;

        if (requesterShare > 0) {
            IERC20(e.token).safeTransfer(e.requester, requesterShare);
        }
        if (performerShare > 0) {
            IERC20(e.token).safeTransfer(e.performer, performerShare);
        }

        emit EscrowResolved(taskId, requesterShare, performerShare);
    }

    function markDelivered(bytes32 taskId) external onlyRole(KEEPER_ROLE) {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        e.deliveredAt = block.timestamp;
    }

    function getEscrow(bytes32 taskId) external view returns (Escrow memory) {
        return escrows[taskId];
    }

    function setTreasury(address _treasury) external onlyRole(DEFAULT_ADMIN_ROLE) {
        platformTreasury = _treasury;
    }

    function setTokenWhitelist(address token, bool allowed) external onlyRole(DEFAULT_ADMIN_ROLE) {
        whitelistedTokens[token] = allowed;
    }

    function _releaseInternal(Escrow storage e) internal {
        e.state = EscrowState.Released;

        uint256 performerAmount = e.amount - e.platformFee;

        IERC20(e.token).safeTransfer(e.performer, performerAmount);
        IERC20(e.token).safeTransfer(platformTreasury, e.platformFee);

        emit EscrowReleased(e.taskId, performerAmount, e.platformFee);
    }
}
