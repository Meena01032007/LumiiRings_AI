# ML Workspace

## Purpose

Feature-engineered risk prediction pipeline for mobile safety monitoring.

## Structure

- `feature_engineering/features.py` feature extraction helpers
- `data_pipeline/sample_training_data.csv` sample training set
- `training/train_model.py` baseline model training
- `export_tflite/export_tflite.py` TFLite conversion placeholder

## Run

```bash
cd ml
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python training/train_model.py
```
