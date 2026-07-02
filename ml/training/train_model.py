from pathlib import Path
import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report


ROOT = Path(__file__).resolve().parents[1]
MODEL_DIR = ROOT / "artifacts"
MODEL_DIR.mkdir(parents=True, exist_ok=True)


def train(csv_path: Path):
    df = pd.read_csv(csv_path)
    y = df["label"]
    X = df.drop(columns=["label"])

    x_train, x_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    model = RandomForestClassifier(
        n_estimators=120,
        max_depth=10,
        random_state=42,
        class_weight="balanced",
    )
    model.fit(x_train, y_train)
    preds = model.predict(x_test)
    print(classification_report(y_test, preds))

    out = MODEL_DIR / "risk_rf.joblib"
    joblib.dump(model, out)
    print(f"saved model: {out}")


if __name__ == "__main__":
    sample = ROOT / "data_pipeline" / "sample_training_data.csv"
    if not sample.exists():
        raise FileNotFoundError(f"missing training file: {sample}")
    train(sample)
