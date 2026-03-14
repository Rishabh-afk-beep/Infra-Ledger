from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import IsolationForest


def main() -> None:
    model_path = Path(__file__).resolve().parents[2] / "models" / "isolation_forest.joblib"
    model_path.parent.mkdir(parents=True, exist_ok=True)
    sample = np.array(
        [
            [18, 22, 3, 30, 0.35],
            [22, 28, 4, 45, 0.40],
            [26, 32, 4, 60, 0.45],
            [30, 36, 5, 75, 0.50],
            [34, 40, 5, 90, 0.55],
            [38, 45, 6, 120, 0.60],
            [20, 25, 3, 35, 0.35],
            [24, 30, 4, 55, 0.40],
            [28, 34, 4, 70, 0.45],
            [32, 38, 5, 85, 0.50],
            [36, 42, 6, 100, 0.55],
            [40, 48, 7, 130, 0.65],
        ]
    )
    model = IsolationForest(n_estimators=100, contamination=0.1, random_state=42)
    model.fit(sample)
    scores = model.score_samples(sample)
    joblib.dump(
        {
            "model": model,
            "score_min": float(np.min(scores)),
            "score_max": float(np.max(scores)),
            "model_version": "v2.0",
        },
        model_path,
    )
    print(f"saved model to {model_path}")


if __name__ == "__main__":
    main()
