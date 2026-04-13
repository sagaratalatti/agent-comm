// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/TaskEscrow.sol";

contract Deploy is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address treasury = vm.envAddress("PLATFORM_TREASURY_ADDRESS");

        // Base Sepolia USDC
        address usdc = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;

        address[] memory tokens = new address[](1);
        tokens[0] = usdc;

        vm.startBroadcast(deployerKey);
        TaskEscrow escrow = new TaskEscrow(treasury, tokens);
        vm.stopBroadcast();

        console.log("TaskEscrow deployed at:", address(escrow));
    }
}
