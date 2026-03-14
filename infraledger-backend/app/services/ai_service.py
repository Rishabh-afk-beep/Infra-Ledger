from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.ensemble import IsolationForest

try:
    import shap
except Exception:
    shap = None

from app.db.mongodb import analysis_collection, projects_collection, proofs_collection, transactions_collection


class AIService:
    model_version = "v1.1"
    feature_names = [
        "funds_released_pct",
        "completion_pct",
        "proof_count",
        "days_elapsed",
        "release_frequency",
        "proof_per_fund_ratio",
        "budget_burn_rate",
    ]

    def __init__(self) -> None:
        self.model_path = Path(__file__).resolve().parents[2] / "models" / "isolation_forest.joblib"
        self.model, self.training_score_min, self.training_score_max = self._load_or_create_model_bundle()

    def _reference_training_data(self) -> np.ndarray:
        return np.array(
            [
                [0, 0, 0, 0, 0.0, 0.0, 0],
                [5, 8, 1, 7, 0.10, 0.20, -3],
                [8, 12, 1, 10, 0.12, 0.12, -4],
                [10, 18, 2, 14, 0.15, 0.20, -8],
                [12, 20, 2, 21, 0.18, 0.17, -8],
                [15, 24, 3, 28, 0.20, 0.20, -9],
                [18, 22, 3, 30, 0.35, 1.15, -4],
                [22, 28, 4, 45, 0.40, 1.25, -3],
                [26, 32, 4, 60, 0.45, 1.10, -2],
                [30, 36, 5, 75, 0.50, 1.08, -2],
                [34, 40, 5, 90, 0.55, 0.95, -1],
                [38, 45, 6, 120, 0.60, 0.90, -1],
                [20, 25, 3, 35, 0.35, 1.20, -5],
                [24, 30, 4, 55, 0.40, 1.18, -4],
                [28, 34, 4, 70, 0.45, 1.05, -2],
                [32, 38, 5, 85, 0.50, 1.00, -2],
                [36, 42, 6, 100, 0.55, 0.92, -1],
                [40, 48, 7, 130, 0.65, 0.88, 0],
                [27, 33, 4, 65, 0.45, 1.07, -3],
                [31, 37, 5, 95, 0.52, 0.99, -1],
                [35, 43, 6, 110, 0.58, 0.94, -1],
                [29, 35, 5, 80, 0.48, 1.02, -2],
            ],
            dtype=float,
        )

    def _load_or_create_model_bundle(self) -> tuple[IsolationForest, float, float]:
        self.model_path.parent.mkdir(parents=True, exist_ok=True)
        reference_train_data = self._reference_training_data()
        expected_training_rows = int(reference_train_data.shape[0])
        expected_features = len(self.feature_names)

        if self.model_path.exists():
            bundle = joblib.load(self.model_path)
            if isinstance(bundle, dict) and "model" in bundle:
                model = bundle["model"]
                score_min = float(bundle.get("score_min", -0.8))
                score_max = float(bundle.get("score_max", -0.2))
                model_features = int(getattr(model, "n_features_in_", expected_features))
                bundle_rows = int(bundle.get("training_rows", -1))
                if model_features == expected_features and bundle_rows == expected_training_rows:
                    return model, score_min, score_max

        train_data = reference_train_data
        model = IsolationForest(n_estimators=100, contamination=0.1, random_state=42)
        model.fit(train_data)
        training_scores = model.score_samples(train_data)
        score_min = float(np.min(training_scores))
        score_max = float(np.max(training_scores))
        joblib.dump(
            {
                "model": model,
                "score_min": score_min,
                "score_max": score_max,
                "model_version": self.model_version,
                "training_rows": expected_training_rows,
                "created_at": datetime.now(UTC),
            },
            self.model_path,
        )
        return model, score_min, score_max

    def _anomaly_score(self, features: list[float]) -> float:
        sample_score = float(self.model.score_samples(np.array([features], dtype=float))[0])
        score_span = (self.training_score_max - self.training_score_min) or 1e-9
        normalized = (self.training_score_max - sample_score) / score_span
        bounded = float(np.clip(normalized, 0.0, 1.0))
        return round(bounded**2.4, 4)

    def _coerce_datetime(self, value: Any) -> datetime:
        if isinstance(value, datetime):
            return value if value.tzinfo else value.replace(tzinfo=UTC)
        if isinstance(value, str):
            normalized = value.replace("Z", "+00:00")
            parsed = datetime.fromisoformat(normalized)
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)
        return datetime.now(UTC)

    def _risk_level(self, risk_score: float) -> str:
        if risk_score > 0.6:
            return "high"
        if risk_score >= 0.3:
            return "medium"
        return "normal"

    def check_hard_rules(self, features: dict[str, float | int]) -> list[str]:
        triggered: list[str] = []
        funds_released_pct = float(features.get("funds_released_pct", 0))
        completion_pct = float(features.get("completion_pct", 0))
        proof_count = int(features.get("proof_count", 0))
        days_elapsed = int(features.get("days_elapsed", 0))
        release_frequency = float(features.get("release_frequency", 0))

        if funds_released_pct >= 80 and completion_pct <= 30:
            triggered.append("critical_progress_mismatch")
        if proof_count == 0 and funds_released_pct >= 40:
            triggered.append("no_proof_high_spend")
        if days_elapsed >= 60 and completion_pct <= 20:
            triggered.append("delayed_low_progress")
        if release_frequency >= 1.5 and completion_pct < 40:
            triggered.append("rapid_release_low_progress")
        return triggered

    def generate_explanation(self, risk_level: str, features: dict[str, float | int], triggered_rules: list[str]) -> str:
        if triggered_rules:
            return f"Risk elevated due to rule triggers: {', '.join(triggered_rules)}."

        funds_released_pct = float(features.get("funds_released_pct", 0))
        completion_pct = float(features.get("completion_pct", 0))
        proof_count = int(features.get("proof_count", 0))
        budget_burn_rate = float(features.get("budget_burn_rate", 0))

        if risk_level == "high":
            return (
                "High anomaly risk from spending/progress imbalance "
                f"(released {funds_released_pct:.1f}% vs completion {completion_pct:.1f}%, proofs {proof_count})."
            )
        if risk_level == "medium":
            return (
                "Moderate anomaly risk with partial mismatch between funds and progress "
                f"(burn gap {budget_burn_rate:.1f})."
            )
        return "Normal risk profile based on current funding, progress, and proof activity."

    def _calculate_shap_importance(self, features: list[float]) -> dict[str, float]:
        if shap is None:
            return {}
        try:
            explainer = shap.TreeExplainer(self.model)
            values = explainer.shap_values(np.array([features], dtype=float))
            arr = np.array(values)
            if arr.ndim == 3:
                arr = arr[0]
            arr = np.abs(arr[0]) if arr.ndim == 2 else np.abs(arr)
            return {
                key: round(float(val), 6)
                for key, val in sorted(zip(self.feature_names, arr.tolist(), strict=False), key=lambda item: item[1], reverse=True)
            }
        except Exception:
            return {}

    def score_features(
        self,
        *,
        funds_released_pct: float,
        completion_pct: float,
        proof_count: int,
        days_since_start: int,
        fund_release_frequency: float,
        proof_per_fund_ratio: float | None = None,
        budget_burn_rate: float | None = None,
    ) -> tuple[float, str]:
        resolved_proof_per_fund_ratio = (
            float(proof_per_fund_ratio)
            if proof_per_fund_ratio is not None
            else round(float(proof_count) / max(float(funds_released_pct), 1.0), 4)
        )
        resolved_budget_burn_rate = (
            float(budget_burn_rate) if budget_burn_rate is not None else round(float(funds_released_pct) - float(completion_pct), 2)
        )
        features = [
            float(funds_released_pct),
            float(completion_pct),
            float(proof_count),
            float(max(days_since_start, 0)),
            float(max(fund_release_frequency, 0.0)),
            float(max(resolved_proof_per_fund_ratio, 0.0)),
            float(resolved_budget_burn_rate),
        ]
        risk_score = self._anomaly_score(features)
        rules = self.check_hard_rules(
            {
                "funds_released_pct": funds_released_pct,
                "completion_pct": completion_pct,
                "proof_count": proof_count,
                "days_elapsed": days_since_start,
                "release_frequency": fund_release_frequency,
            }
        )
        if rules:
            risk_score = max(risk_score, 0.9)
        return risk_score, self._risk_level(risk_score)

    async def analyze_project(self, project_id: str) -> dict[str, Any] | None:
        project = await projects_collection().find_one({"project_id": project_id})
        if not project:
            return None

        transaction_count = await transactions_collection().count_documents({"project_id": project_id})
        proof_count = await proofs_collection().count_documents({"project_id": project_id})

        total_budget = max(project.get("total_budget_paise", 1), 1)
        funds_released = project.get("funds_released_paise", 0)
        funds_released_pct = round((funds_released / total_budget) * 100, 2)
        completion_pct = float(project.get("completion_percentage", 0))
        start_date = self._coerce_datetime(project.get("start_date"))
        days_elapsed = max((datetime.now(UTC) - start_date).days, 0)
        weeks_elapsed = max(days_elapsed / 7, 1)
        release_frequency = round(transaction_count / weeks_elapsed, 4)
        proof_per_fund_ratio = round(float(proof_count) / max(float(funds_released_pct), 1.0), 4)
        budget_burn_rate = round(float(funds_released_pct) - float(completion_pct), 2)

        features_payload = {
            "funds_released_pct": funds_released_pct,
            "completion_pct": completion_pct,
            "proof_count": proof_count,
            "days_elapsed": days_elapsed,
            "release_frequency": release_frequency,
            "proof_per_fund_ratio": proof_per_fund_ratio,
            "budget_burn_rate": budget_burn_rate,
        }
        triggered_rules = self.check_hard_rules(features_payload)

        risk_score, risk_level = self.score_features(
            funds_released_pct=funds_released_pct,
            completion_pct=completion_pct,
            proof_count=proof_count,
            days_since_start=days_elapsed,
            fund_release_frequency=release_frequency,
            proof_per_fund_ratio=proof_per_fund_ratio,
            budget_burn_rate=budget_burn_rate,
        )
        if triggered_rules:
            risk_score = max(risk_score, 0.9)
            risk_level = "high"

        explanation = self.generate_explanation(risk_level, features_payload, triggered_rules)
        shap_importance = self._calculate_shap_importance(
            [
                float(funds_released_pct),
                float(completion_pct),
                float(proof_count),
                float(days_elapsed),
                float(release_frequency),
                float(proof_per_fund_ratio),
                float(budget_burn_rate),
            ]
        )

        doc = {
            "project_id": project_id,
            "risk_score": risk_score,
            "risk_level": risk_level,
            "features": features_payload,
            "anomaly_flag": risk_level == "high",
            "explanation": explanation,
            "triggered_rules": triggered_rules,
            "shap_importance": shap_importance,
            "reviewed_by": None,
            "review_note": None,
            "reviewed_at": None,
            "analyzed_at": datetime.now(UTC),
            "model_version": self.model_version,
        }
        await analysis_collection().insert_one(doc)
        await projects_collection().update_one(
            {"project_id": project_id},
            {
                "$set": {
                    "risk_score": risk_score,
                    "risk_level": risk_level,
                    "last_analyzed_at": doc["analyzed_at"],
                    "updated_at": datetime.now(UTC),
                }
            },
        )
        return doc

    async def run_periodic_analysis(self) -> None:
        cursor = projects_collection().find({"status": {"$in": ["active", "flagged"]}})
        async for project in cursor:
            try:
                await self.analyze_project(project["project_id"])
            except Exception:
                continue

    async def get_dashboard_metrics(self) -> dict[str, Any]:
        total_projects = await projects_collection().count_documents({})
        high_risk_projects = await projects_collection().count_documents({"risk_level": "high"})
        total_transactions = await transactions_collection().count_documents({})
        total_proofs = await proofs_collection().count_documents({})
        return {
            "total_projects": total_projects,
            "high_risk_projects": high_risk_projects,
            "total_transactions": total_transactions,
            "total_proofs": total_proofs,
        }

    async def get_risk_trend(self, project_id: str, limit: int = 10) -> list[dict[str, Any]]:
        limit_value = max(1, limit)
        source = analysis_collection()
        try:
            cursor = source.find(
                {"project_id": project_id},
                {"_id": 0, "project_id": 1, "analyzed_at": 1, "risk_score": 1, "risk_level": 1},
            )
        except TypeError:
            cursor = source.find({"project_id": project_id})
        cursor = cursor.sort("analyzed_at", -1).limit(limit_value)
        latest = await cursor.to_list(length=limit_value)
        latest = [
            {
                "project_id": item.get("project_id", project_id),
                "analyzed_at": item.get("analyzed_at"),
                "risk_score": item.get("risk_score"),
                "risk_level": item.get("risk_level"),
            }
            for item in latest
        ]
        latest.reverse()
        return latest

    async def review_analysis(self, project_id: str, reviewer_uid: str, note: str) -> dict[str, Any] | None:
        latest = await analysis_collection().find_one({"project_id": project_id}, sort=[("analyzed_at", -1)])
        if not latest:
            return None
        updated_fields = {
            "reviewed_by": reviewer_uid,
            "review_note": note,
            "reviewed_at": datetime.now(UTC),
        }
        await analysis_collection().update_one({"_id": latest["_id"]}, {"$set": updated_fields})
        latest.update(updated_fields)
        return latest
