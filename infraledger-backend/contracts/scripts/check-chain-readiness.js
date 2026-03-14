const { ethers } = require("hardhat");

async function main() {
  const contractAddress = process.env.CONTRACT_ADDRESS;
  const [deployer] = await ethers.getSigners();
  const provider = deployer.provider;

  const balanceWei = await provider.getBalance(deployer.address);
  const feeData = await provider.getFeeData();

  console.log("network=amoy");
  console.log("deployer=", deployer.address);
  console.log("balance_wei=", balanceWei.toString());
  console.log("balance_matic=", ethers.formatEther(balanceWei));
  if (feeData.maxFeePerGas) {
    console.log("max_fee_gwei=", ethers.formatUnits(feeData.maxFeePerGas, "gwei"));
  }
  if (feeData.maxPriorityFeePerGas) {
    console.log("max_priority_fee_gwei=", ethers.formatUnits(feeData.maxPriorityFeePerGas, "gwei"));
  }

  if (contractAddress && /^0x[a-fA-F0-9]{40}$/.test(contractAddress)) {
    const contract = await ethers.getContractAt("InfraLedger", contractAddress);
    const projectCounter = await contract.projectCounter();
    console.log("contract=", contractAddress);
    console.log("project_counter=", projectCounter.toString());
  } else {
    console.log("contract=invalid_or_missing");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
