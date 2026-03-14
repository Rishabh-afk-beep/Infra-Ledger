// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract InfraLedger {
    address public owner;

    struct Project {
        uint256 projectId;
        string name;
        uint256 budget;
        address contractor;
        uint256 createdAt;
        bool exists;
    }

    struct FundRelease {
        uint256 projectId;
        uint256 amount;
        uint256 timestamp;
        address releasedBy;
    }

    struct Proof {
        uint256 projectId;
        string ipfsHash;
        uint256 timestamp;
        address uploadedBy;
    }

    mapping(uint256 => Project) public projects;
    FundRelease[] public fundReleases;
    Proof[] public proofs;
    uint256 public projectCounter;

    event ProjectCreated(uint256 indexed projectId, string name, uint256 budget);
    event FundsReleased(uint256 indexed projectId, uint256 amount, address releasedBy);
    event ProofAdded(uint256 indexed projectId, string ipfsHash);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not authorized");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    function createProject(string memory name, uint256 budget, address contractor) external onlyOwner returns (uint256) {
        projectCounter++;
        projects[projectCounter] = Project(projectCounter, name, budget, contractor, block.timestamp, true);
        emit ProjectCreated(projectCounter, name, budget);
        return projectCounter;
    }

    function releaseFunds(uint256 projectId, uint256 amount) external onlyOwner {
        require(projects[projectId].exists, "Project not found");
        fundReleases.push(FundRelease(projectId, amount, block.timestamp, msg.sender));
        emit FundsReleased(projectId, amount, msg.sender);
    }

    function addProof(uint256 projectId, string memory ipfsHash) external onlyOwner {
        require(projects[projectId].exists, "Project not found");
        proofs.push(Proof(projectId, ipfsHash, block.timestamp, msg.sender));
        emit ProofAdded(projectId, ipfsHash);
    }
}
