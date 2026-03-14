import asyncio
import importlib
import json
from typing import Any, cast

from app.config import get_settings
from app.core.exceptions import BlockchainError

Web3Client: Any = None
try:
    web3_module = importlib.import_module("web3")
    Web3Client = getattr(web3_module, "Web3")
except Exception:
    Web3Client = None


class BlockchainService:
    def __init__(self) -> None:
        self.settings = get_settings()

    def _validate_enabled_configuration(self) -> None:
        if not self.settings.blockchain_enabled:
            return
        if Web3Client is None:
            raise BlockchainError("web3 is unavailable. Use Python 3.11/3.12 or install required build toolchain")
        if not self.settings.polygon_amoy_rpc_url:
            raise BlockchainError("POLYGON_AMOY_RPC_URL is not configured")
        if not self.settings.deployer_private_key:
            raise BlockchainError("DEPLOYER_PRIVATE_KEY is not configured")
        if not self.settings.contract_address:
            raise BlockchainError("CONTRACT_ADDRESS is not configured")
        if not self.settings.contract_abi_json:
            raise BlockchainError("CONTRACT_ABI_JSON is not configured")

    def _build_contract(self) -> tuple[Any, Any, str]:
        self._validate_enabled_configuration()
        if not self.settings.blockchain_enabled:
            return None, None, ""

        web3 = Web3Client(Web3Client.HTTPProvider(self.settings.polygon_amoy_rpc_url))
        if not web3.is_connected():
            raise BlockchainError("Unable to connect to Polygon RPC")

        try:
            abi = json.loads(self.settings.contract_abi_json or "[]")
        except Exception:
            raise BlockchainError("CONTRACT_ABI_JSON is invalid JSON")

        contract = web3.eth.contract(
            address=Web3Client.to_checksum_address(cast(str, self.settings.contract_address)),
            abi=abi,
        )
        sender = web3.eth.account.from_key(self.settings.deployer_private_key).address
        return web3, contract, sender

    async def _with_retries(self, operation_name: str, operation):
        last_error: Exception | None = None
        for attempt in range(1, 4):
            try:
                return await operation()
            except Exception as exc:
                last_error = exc
                if attempt < 3:
                    await asyncio.sleep(2 ** (attempt - 1))
        raise BlockchainError(f"{operation_name} failed after retries: {last_error}")

    async def create_project(self, name: str, budget_paise: int, contractor_wallet: str) -> tuple[str, int]:
        if budget_paise <= 0:
            raise BlockchainError("Invalid budget amount")
        if not self.settings.blockchain_enabled:
            return "0xDEMO_PROJECT_TX_HASH", 1

        async def _op() -> tuple[str, int]:
            web3, contract, sender = self._build_contract()
            nonce = await asyncio.to_thread(web3.eth.get_transaction_count, sender, "pending")
            gas_price = await asyncio.to_thread(lambda: web3.eth.gas_price)
            tx = await asyncio.to_thread(
                lambda: contract.functions.createProject(name, budget_paise, contractor_wallet).build_transaction(
                    {
                        "from": sender,
                        "nonce": nonce,
                        "gasPrice": gas_price,
                        "chainId": web3.eth.chain_id,
                    }
                )
            )
            estimated_gas = await asyncio.to_thread(web3.eth.estimate_gas, tx)
            tx["gas"] = int(estimated_gas * 1.2)
            signed = web3.eth.account.sign_transaction(tx, private_key=self.settings.deployer_private_key)
            raw_tx = getattr(signed, "raw_transaction", None) or getattr(signed, "rawTransaction", None)
            tx_hash_bytes = await asyncio.to_thread(web3.eth.send_raw_transaction, raw_tx)
            receipt = await asyncio.to_thread(web3.eth.wait_for_transaction_receipt, tx_hash_bytes, 180)
            project_id = int(await asyncio.to_thread(lambda: contract.functions.projectCounter().call()))
            return receipt.transactionHash.hex(), project_id

        return await self._with_retries("createProject", _op)

    async def release_funds(self, blockchain_project_id: int, amount_paise: int) -> str:
        if blockchain_project_id <= 0 or amount_paise <= 0:
            raise BlockchainError("Invalid release parameters")
        if not self.settings.blockchain_enabled:
            return "0xDEMO_FUNDS_TX_HASH"

        async def _op() -> str:
            web3, contract, sender = self._build_contract()
            nonce = await asyncio.to_thread(web3.eth.get_transaction_count, sender, "pending")
            gas_price = await asyncio.to_thread(lambda: web3.eth.gas_price)
            tx = await asyncio.to_thread(
                lambda: contract.functions.releaseFunds(blockchain_project_id, amount_paise).build_transaction(
                    {
                        "from": sender,
                        "nonce": nonce,
                        "gasPrice": gas_price,
                        "chainId": web3.eth.chain_id,
                    }
                )
            )
            estimated_gas = await asyncio.to_thread(web3.eth.estimate_gas, tx)
            tx["gas"] = int(estimated_gas * 1.2)
            signed = web3.eth.account.sign_transaction(tx, private_key=self.settings.deployer_private_key)
            raw_tx = getattr(signed, "raw_transaction", None) or getattr(signed, "rawTransaction", None)
            tx_hash_bytes = await asyncio.to_thread(web3.eth.send_raw_transaction, raw_tx)
            receipt = await asyncio.to_thread(web3.eth.wait_for_transaction_receipt, tx_hash_bytes, 180)
            return receipt.transactionHash.hex()

        return await self._with_retries("releaseFunds", _op)

    async def add_proof(self, blockchain_project_id: int, ipfs_hash: str) -> str:
        if blockchain_project_id <= 0 or not ipfs_hash:
            raise BlockchainError("Invalid proof parameters")
        if not self.settings.blockchain_enabled:
            return "0xDEMO_PROOF_TX_HASH"

        async def _op() -> str:
            web3, contract, sender = self._build_contract()
            nonce = await asyncio.to_thread(web3.eth.get_transaction_count, sender, "pending")
            gas_price = await asyncio.to_thread(lambda: web3.eth.gas_price)
            tx = await asyncio.to_thread(
                lambda: contract.functions.addProof(blockchain_project_id, ipfs_hash).build_transaction(
                    {
                        "from": sender,
                        "nonce": nonce,
                        "gasPrice": gas_price,
                        "chainId": web3.eth.chain_id,
                    }
                )
            )
            estimated_gas = await asyncio.to_thread(web3.eth.estimate_gas, tx)
            tx["gas"] = int(estimated_gas * 1.2)
            signed = web3.eth.account.sign_transaction(tx, private_key=self.settings.deployer_private_key)
            raw_tx = getattr(signed, "raw_transaction", None) or getattr(signed, "rawTransaction", None)
            tx_hash_bytes = await asyncio.to_thread(web3.eth.send_raw_transaction, raw_tx)
            receipt = await asyncio.to_thread(web3.eth.wait_for_transaction_receipt, tx_hash_bytes, 180)
            return receipt.transactionHash.hex()

        return await self._with_retries("addProof", _op)
