// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/TaskEscrow.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockUSDC is ERC20 {
    constructor() ERC20("USD Coin", "USDC") {
        _mint(msg.sender, 1_000_000e6);
    }
    function decimals() public pure override returns (uint8) { return 6; }
}

contract TaskEscrowTest is Test {
    TaskEscrow public escrow;
    MockUSDC public usdc;
    address public treasury = address(0xBEEF);
    address public requester = address(0x1);
    address public performer = address(0x2);
    bytes32 public taskId = keccak256("task-1");

    function setUp() public {
        usdc = new MockUSDC();
        address[] memory tokens = new address[](1);
        tokens[0] = address(usdc);
        escrow = new TaskEscrow(treasury, tokens);

        usdc.transfer(requester, 10_000e6);
    }

    function test_createEscrow() public {
        vm.startPrank(requester);
        usdc.approve(address(escrow), 100e6);
        escrow.createEscrow(taskId, address(usdc), 100e6, performer);
        vm.stopPrank();

        ITaskEscrow.Escrow memory e = escrow.getEscrow(taskId);
        assertEq(e.amount, 100e6);
        assertEq(e.platformFee, 5e6); // 5%
        assertEq(uint256(e.state), uint256(ITaskEscrow.EscrowState.Funded));
    }

    function test_release() public {
        _createFundedEscrow();

        vm.prank(requester);
        escrow.release(taskId);

        ITaskEscrow.Escrow memory e = escrow.getEscrow(taskId);
        assertEq(uint256(e.state), uint256(ITaskEscrow.EscrowState.Released));
        assertEq(usdc.balanceOf(performer), 95e6); // 95%
        assertEq(usdc.balanceOf(treasury), 5e6);   // 5%
    }

    function test_refund() public {
        _createFundedEscrow();

        vm.prank(requester);
        escrow.refund(taskId);

        assertEq(usdc.balanceOf(requester), 10_000e6); // full amount back
    }

    function test_cancelWithPartialRefund() public {
        _createFundedEscrow();

        vm.prank(requester);
        escrow.cancelWithPartialRefund(taskId);

        assertEq(usdc.balanceOf(requester), 9990e6); // 9900 + 90 = 9990
        assertEq(usdc.balanceOf(performer), 10e6);     // 10%
    }

    function test_dispute_and_resolve() public {
        _createFundedEscrow();

        vm.prank(requester);
        escrow.dispute(taskId);

        ITaskEscrow.Escrow memory e = escrow.getEscrow(taskId);
        assertEq(uint256(e.state), uint256(ITaskEscrow.EscrowState.Disputed));

        // Resolve: 60/40 split
        escrow.resolveDispute(taskId, 60e6, 40e6);
        assertEq(usdc.balanceOf(requester), 9960e6); // 9900 + 60
        assertEq(usdc.balanceOf(performer), 40e6);
    }

    function test_autoRelease() public {
        _createFundedEscrow();

        // Mark delivered
        escrow.markDelivered(taskId);

        // Warp 48h + 1s
        vm.warp(block.timestamp + 48 hours + 1);

        escrow.autoRelease(taskId);
        assertEq(usdc.balanceOf(performer), 95e6);
        assertEq(usdc.balanceOf(treasury), 5e6);
    }

    function test_revert_nonWhitelistedToken() public {
        MockUSDC badToken = new MockUSDC();
        vm.startPrank(requester);
        vm.expectRevert(TaskEscrow.TokenNotWhitelisted.selector);
        escrow.createEscrow(taskId, address(badToken), 100e6, performer);
        vm.stopPrank();
    }

    function _createFundedEscrow() internal {
        vm.startPrank(requester);
        usdc.approve(address(escrow), 100e6);
        escrow.createEscrow(taskId, address(usdc), 100e6, performer);
        vm.stopPrank();
    }
}
