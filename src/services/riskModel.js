const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

const mean = (values) => {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

const stdDev = (values) => {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const variance = mean(values.map((value) => (value - avg) ** 2));
  return Math.sqrt(variance);
};

const trend = (values) => {
  if (values.length < 2) return 0;
  return values[values.length - 1] - values[0];
};

export const extractFeatures = ({
  accelWindow,
  gyroWindow,
  speedWindow,
  headingWindow,
  lightWindow,
  audioWindow,
  routeDeviation = 0,
  batteryLevel = 1,
  isLowNetwork = false,
  hourOfDay = 12,
}) => {
  const accelMagnitude = accelWindow.map((sample) => sample.magnitude);
  const accelJerk = accelWindow.map((sample) => sample.jerk);
  const gyroMagnitude = gyroWindow.map((sample) => sample.magnitude);

  const speedSeries = speedWindow.map((sample) => sample.speed);
  const headingChangeSeries = headingWindow.map((sample) => sample.deltaHeading);
  const lightSeries = lightWindow.map((sample) => sample.lux);
  const audioEnergySeries = audioWindow.map((sample) => sample.energy);

  const motionVarianceFeature = clamp(stdDev(accelMagnitude) / 3);
  const jerkFeature = clamp(mean(accelJerk) / 4);
  const gyroFeature = clamp(mean(gyroMagnitude) / 5);
  const speedSpikeFeature = clamp(stdDev(speedSeries) / 4 + Math.abs(trend(speedSeries)) / 6);
  const headingVolatilityFeature = clamp(mean(headingChangeSeries) / 90);
  const lowLightFeature = clamp(1 - Math.min(mean(lightSeries), 250) / 250);
  const audioAnomalyFeature = clamp((mean(audioEnergySeries) - 0.2) / 0.6);
  const locationRiskFeature = clamp(routeDeviation / 400);
  const batteryRiskFeature = clamp((0.35 - batteryLevel) / 0.35);
  const networkRiskFeature = isLowNetwork ? 1 : 0;

  const timeRiskFeature = clamp(
    hourOfDay >= 22 || hourOfDay <= 5 ? 0.9 : hourOfDay <= 7 || hourOfDay >= 20 ? 0.55 : 0.2
  );

  return {
    motionVarianceFeature,
    jerkFeature,
    gyroFeature,
    speedSpikeFeature,
    headingVolatilityFeature,
    lowLightFeature,
    audioAnomalyFeature,
    locationRiskFeature,
    batteryRiskFeature,
    networkRiskFeature,
    timeRiskFeature,
  };
};

export const predictRiskLevel = (features) => {
  const score =
    features.motionVarianceFeature * 0.16 +
    features.jerkFeature * 0.08 +
    features.gyroFeature * 0.1 +
    features.speedSpikeFeature * 0.1 +
    features.headingVolatilityFeature * 0.08 +
    features.lowLightFeature * 0.08 +
    features.audioAnomalyFeature * 0.12 +
    features.locationRiskFeature * 0.14 +
    features.timeRiskFeature * 0.08 +
    features.networkRiskFeature * 0.03 +
    features.batteryRiskFeature * 0.03;

  const boundedScore = clamp(score);

  if (boundedScore >= 0.78) {
    return { score: boundedScore, level: 'CRITICAL' };
  }
  if (boundedScore >= 0.58) {
    return { score: boundedScore, level: 'HIGH' };
  }
  if (boundedScore >= 0.35) {
    return { score: boundedScore, level: 'MODERATE' };
  }
  return { score: boundedScore, level: 'LOW' };
};
