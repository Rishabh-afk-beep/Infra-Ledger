from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


RiskLevel = Literal["normal", "medium", "high"]


class AnalysisFeatureSet(BaseModel):
    funds_released_pct: float
    completion_pct: float
    proof_count: int
    days_elapsed: int
    release_frequency: float
    proof_per_fund_ratio: float | None = None
    budget_burn_rate: float | None = None


class AnalysisRecord(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    project_id: str
    risk_score: float
    risk_level: RiskLevel
    features: AnalysisFeatureSet
    anomaly_flag: bool
    explanation: str | None = None
    triggered_rules: list[str] = Field(default_factory=list)
    shap_importance: dict[str, float] = Field(default_factory=dict)
    reviewed_by: str | None = None
    review_note: str | None = None
    reviewed_at: datetime | None = None
    analyzed_at: datetime
    model_version: str


class AnalysisReviewRequest(BaseModel):
    review_note: str
