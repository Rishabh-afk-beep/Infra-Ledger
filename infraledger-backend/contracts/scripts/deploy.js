async function main() {
  const InfraLedger = await ethers.getContractFactory("InfraLedger");
  const infraLedger = await InfraLedger.deploy();
  await infraLedger.waitForDeployment();
  console.log("InfraLedger deployed to:", await infraLedger.getAddress());
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
