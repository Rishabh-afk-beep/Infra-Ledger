from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


ProjectStatus = Literal["active", "completed", "flagged", "archived"]
RiskLevel = Literal["normal", "medium", "high"]


class ProjectCreateRequest(BaseModel):
    name: str = Field(min_length=3, max_length=200)
    location: str = Field(min_length=2, max_length=300)
    contractor_id: str
    total_budget_paise: int = Field(gt=0)
    start_date: datetime
    end_date: datetime
    description: str | None = Field(default=None, max_length=1000)


class ProjectPatchRequest(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=200)
    location: str | None = Field(default=None, min_length=2, max_length=300)
    end_date: datetime | None = None
    description: str | None = Field(default=None, max_length=1000)
    status: ProjectStatus | None = None
    completion_percentage: float | None = Field(default=None, ge=0, le=100)


class ProjectPublic(BaseModel):
    project_id: str
    name: str
    location: str
    total_budget_paise: int
    funds_released_paise: int
    completion_percentage: float
    status: ProjectStatus
    proof_count: int
    risk_score: float | None = None
    risk_level: RiskLevel | None = None
    last_analyzed_at: datetime | None = None
    start_date: datetime
    end_date: datetime
    blockchain_tx_hash: str
