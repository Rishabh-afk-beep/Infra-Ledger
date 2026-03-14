from datetime import datetime

from pydantic import BaseModel, Field


class ProofUploadMeta(BaseModel):
    description: str = Field(min_length=3, max_length=500)


class ProofPublic(BaseModel):
    project_id: str
    ipfs_hash: str
    ipfs_url: str
    file_name: str
    file_size: int
    file_type: str
    description: str
    blockchain_tx_hash: str
    created_at: datetime
