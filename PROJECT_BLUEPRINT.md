# Women's Safety Monitoring Project Blueprint

This repository now contains:

- `mobile` app implementation in root React Native app (`src/`)
- `backend/` Node.js API scaffold
- `ml/` feature + training pipeline scaffold
- `dashboard/` optional web dashboard scaffold
- `docs/` architecture, APIs, UI, and ML design

## Folder Structure

```text
lumiiring/
  src/
    config/
    modules/
      user/
      monitoring/
      alerts/
      risk/
    screens/
    services/
      security/
    state/
  backend/
    src/
      modules/
      middleware/
      config/
      utils/
  ml/
    data_pipeline/
    feature_engineering/
    training/
    export_tflite/
  dashboard/
    src/
      pages/
      services/
  docs/
```

## Sample Code Snippets

### Monitoring Logic

```js
import { runRiskInference } from './src/modules/risk/riskInferenceService';
import { monitoringService } from './src/modules/monitoring/monitoringService';

async function monitorTick(sessionId, signalPack) {
  const prediction = runRiskInference(signalPack);
  await monitoringService.sendPing(sessionId, {
    location: signalPack.location,
    featureVector: prediction.featureVector,
    riskScore: prediction.score,
    riskLevel: prediction.level,
  });
  return prediction;
}
```

### ML Prediction

```js
import { runRiskInference } from './src/modules/risk/riskInferenceService';

const result = runRiskInference({
  accelWindow: [{ magnitude: 0.2, jerk: 0.1 }],
  gyroWindow: [{ magnitude: 0.05 }],
  speedWindow: [{ speed: 1.0 }],
  headingWindow: [{ deltaHeading: 10 }],
  lightWindow: [{ lux: 80 }],
  audioWindow: [{ energy: 0.35 }],
  routeDeviation: 120,
  batteryLevel: 0.4,
  isLowNetwork: false,
  hourOfDay: 23,
});
```

### SOS Trigger

```js
import { alertService } from './src/modules/alerts/alertService';

await alertService.triggerManualSos({
  sessionId,
  location: { lat, lng, ts: Date.now() },
  riskScore: 0.92,
  riskLevel: 'HIGH',
});
```

## State Management

`src/state/AppStateContext.js` provides app-wide state slices for:

- user data
- monitoring state
- risk state
- alerts timeline

## Run Instructions

### Mobile

```bash
npm install
npx expo start -c
```

### Backend

```bash
cd backend
npm install
npm run dev
```

### ML Baseline Training

```bash
cd ml
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python training/train_model.py
```
