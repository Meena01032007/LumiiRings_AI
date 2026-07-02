# ML Pipeline

## Objective

Predict user safety risk in real time using feature-engineered sensor and context data.

## Inputs (Feature-Engineered)

- Accelerometer: movement variance, jerk score
- Gyroscope: orientation volatility
- Audio: ambient energy/noise class score
- Location: route deviation + area risk score
- Time of day: risk weight
- Lighting: low-light risk feature
- Device context: battery/network penalties

## Pipeline Stages

1. Data ingestion (windowed sensor stream)
2. Feature engineering (no direct raw-to-model scoring)
3. Labeling (`safe`, `concern`, `incident`)
4. Training (`RandomForest` baseline + compact model export)
5. Model validation (`AUC`, `F1`, calibration)
6. TFLite export for on-device inference
7. Runtime inference + thresholding to `LOW/MEDIUM/HIGH`

## Runtime Inference Policy

- Inference interval: 8s (adaptive to motion)
- Escalation threshold:
  - `HIGH` if score >= 0.75
  - `MEDIUM` if score >= 0.45
  - `LOW` otherwise

## Governance

- Retrain cadence: monthly or after drift detection
- Feature drift checks on backend logs
- Human review of false-positive/false-negative incidents
