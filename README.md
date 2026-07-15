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

### Backend (Local Node.js)

```bash
cd backend
npm install
npm run dev
```

### Backend (Docker & Docker Compose)

The backend is fully containerized for production and development. The React Native (Expo) mobile app continues running normally on your physical device or emulator and communicates with the Docker container over port 4000 (`http://<LAN_IP>:4000/api/v1`).

#### Using Docker Compose (Recommended)

1. **Start the backend container (and build if needed):**
   ```bash
   docker compose up -d
   ```
   *This loads environment variables automatically from `backend/.env` and maps port `4000:4000`.*

2. **Check logs:**
   ```bash
   docker compose logs -f backend
   ```

3. **Stop the backend container:**
   ```bash
   docker compose down
   ```

4. **Rebuild the backend container (after making code changes):**
   ```bash
   docker compose up -d --build
   ```

#### Using Standalone Docker Commands

- **Build the image manually:**
  ```bash
  docker build -t lumiiring-backend ./backend
  ```

- **Run the container manually:**
  ```bash
  docker run -d -p 4000:4000 --name lumiiring-backend --env-file ./backend/.env lumiiring-backend
  ```

- **Stop and remove the container:**
  ```bash
  docker stop lumiiring-backend && docker rm lumiiring-backend
  ```

- **Rebuild from scratch:**
  ```bash
  docker build --no-cache -t lumiiring-backend ./backend
  ```

### ML Baseline Training

```bash
cd ml
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python training/train_model.py
```
