import { APP_CONFIG } from '../../config/appConfig';
import { extractFeatures, predictRiskLevel } from '../../services/riskModel';

function toFeatureVector(features) {
  return [
    features.motionVarianceFeature,
    features.jerkFeature,
    features.gyroFeature,
    features.speedSpikeFeature,
    features.headingVolatilityFeature,
    features.lowLightFeature,
    features.audioAnomalyFeature,
    features.locationRiskFeature,
    features.timeRiskFeature,
    features.networkRiskFeature,
    features.batteryRiskFeature,
  ];
}

function mapLevel(score) {
  if (score >= APP_CONFIG.RISK_THRESHOLDS.HIGH) return 'HIGH';
  if (score >= APP_CONFIG.RISK_THRESHOLDS.MEDIUM) return 'MEDIUM';
  return 'LOW';
}

export function runRiskInference(input) {
  const engineered = extractFeatures(input);
  const prediction = predictRiskLevel(engineered);
  const normalizedLevel = mapLevel(prediction.score);
  return {
    score: prediction.score,
    level: normalizedLevel,
    featureVector: toFeatureVector(engineered),
    engineered,
  };
}
