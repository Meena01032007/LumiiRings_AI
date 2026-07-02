"""
Placeholder export script.

Recommended production path:
1) Train tree-based model for explainability.
2) Train compact neural net to mimic calibrated probabilities.
3) Convert compact net to TFLite for on-device inference.
"""

from pathlib import Path


def main():
    root = Path(__file__).resolve().parents[1]
    artifacts = root / "artifacts"
    artifacts.mkdir(parents=True, exist_ok=True)
    print("TODO: add TFLite conversion once compact model is available.")
    print(f"artifacts dir: {artifacts}")


if __name__ == "__main__":
    main()
