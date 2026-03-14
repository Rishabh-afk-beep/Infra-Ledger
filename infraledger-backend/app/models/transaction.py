from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


TransactionStatus = Literal["pending", "confirmed", "failed"]


class FundReleaseRequest(BaseModel):
    amount_paise: int = Field(gt=0)
    purpose: str = Field(min_length=3, max_length=500)
    release_date: datetime | None = None


class TransactionPublic(BaseModel):
    project_id: str
    amount_paise: int
    purpose: str
    release_date: datetime
    blockchain_tx_hash: str
    status: TransactionStatus
