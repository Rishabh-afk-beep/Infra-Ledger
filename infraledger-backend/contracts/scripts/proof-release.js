const { ethers } = require("hardhat");

async function main() {
  const contractAddress = process.env.CONTRACT_ADDRESS;
  if (!contractAddress || !/^0x[a-fA-F0-9]{40}$/.test(contractAddress)) {
    throw new Error("CONTRACT_ADDRESS is missing or invalid in .env");
  }

  const [deployer] = await ethers.getSigners();
  const contract = await ethers.getContractAt("InfraLedger", contractAddress);

  const projectName = `Proof Project ${Date.now()}`;
  const projectBudget = 1000000n;
  const releaseAmount = 1000n;

  const createTx = await contract.createProject(projectName, projectBudget, deployer.address);
  const createReceipt = await createTx.wait();

  let projectId;
  for (const log of createReceipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed && parsed.name === "ProjectCreated") {
        projectId = parsed.args.projectId;
        break;
      }
    } catch {
      // ignore unrelated logs
    }
  }

  if (!projectId) {
    throw new Error("Failed to parse projectId from ProjectCreated event");
  }

  const releaseTx = await contract.releaseFunds(projectId, releaseAmount);
  const releaseReceipt = await releaseTx.wait();

  console.log("network=amoy");
  console.log("contract=", contractAddress);
  console.log("project_id=", projectId.toString());
  console.log("create_tx_hash=", createTx.hash);
  console.log("create_tx_block=", createReceipt.blockNumber);
  console.log("release_tx_hash=", releaseTx.hash);
  console.log("release_tx_block=", releaseReceipt.blockNumber);
  console.log("create_explorer=", `https://amoy.polygonscan.com/tx/${createTx.hash}`);
  console.log("release_explorer=", `https://amoy.polygonscan.com/tx/${releaseTx.hash}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
