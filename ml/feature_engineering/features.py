import numpy as np


def _safe_std(values):
    arr = np.array(values, dtype=float)
    if arr.size < 2:
        return 0.0
    return float(np.std(arr))


def _safe_mean(values):
    arr = np.array(values, dtype=float)
    if arr.size == 0:
        return 0.0
    return float(np.mean(arr))


def extract_features(window):
    """
    window example keys:
    accel_magnitude, accel_jerk, gyro_magnitude, audio_energy,
    route_deviation, hour, lux, area_risk, battery, network_penalty
    """
    hour = float(window.get("hour", 12))
    is_night = 1.0 if hour >= 22 or hour <= 5 else 0.0

    return {
        "movement_variance": _safe_std(window.get("accel_magnitude", [])),
        "jerk_score": _safe_mean(window.get("accel_jerk", [])),
        "orientation_volatility": _safe_std(window.get("gyro_magnitude", [])),
        "noise_score": _safe_mean(window.get("audio_energy", [])),
        "route_deviation_score": float(window.get("route_deviation", 0.0)),
        "time_risk_weight": is_night,
        "low_light_score": max(0.0, 1.0 - float(window.get("lux", 200.0)) / 250.0),
        "area_risk_score": float(window.get("area_risk", 0.0)),
        "battery_penalty": float(window.get("battery", 1.0) < 0.2),
        "network_penalty": float(window.get("network_penalty", 0.0)),
    }
