// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ITaskEscrow {
    enum EscrowState { Funded, Released, Refunded, Disputed, Resolved }

    struct Escrow {
        bytes32 taskId;
        address requester;
        address performer;
        address token;
        uint256 amount;
        uint256 platformFee;
        EscrowState state;
        uint256 createdAt;
        uint256 deliveredAt;
    }

    event EscrowCreated(bytes32 indexed taskId, address requester, address performer, address token, uint256 amount);
    event EscrowReleased(bytes32 indexed taskId, uint256 performerAmount, uint256 platformFee);
    event EscrowRefunded(bytes32 indexed taskId, uint256 amount);
    event EscrowDisputed(bytes32 indexed taskId);
    event EscrowResolved(bytes32 indexed taskId, uint256 requesterShare, uint256 performerShare);

    function createEscrow(bytes32 taskId, address token, uint256 amount, address performer) external;
    function release(bytes32 taskId) external;
    function autoRelease(bytes32 taskId) external;
    function refund(bytes32 taskId) external;
    function cancelWithPartialRefund(bytes32 taskId) external;
    function dispute(bytes32 taskId) external;
    function resolveDispute(bytes32 taskId, uint256 requesterShare, uint256 performerShare) external;
    function getEscrow(bytes32 taskId) external view returns (Escrow memory);
}
