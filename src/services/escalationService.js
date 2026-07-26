/**
 * EscalationService – Full state machine for automatic SOS escalation.
 *
 * STATE MACHINE:
 *   IDLE → SAFE_CHECK → CALLING → RECORDING → IDLE
 *
 * SAFE_CHECK (Stage 1):
 *   - Shows "Are you safe?" overlay with two buttons + countdown
 *   - "I am Safe"   → resolveEmergency() → IDLE  (full stop, no calls, no recording)
 *   - "I need Help" → _startCallingStage() immediately, skip remaining countdown
 *   - Timeout       → _startCallingStage() automatically (NOT a cancellation)
 *
 * CALLING:
 *   - Ringtone plays during call attempts (min 2 calls)
 *   - No recording
 *   - If user answers (confirms safe) → resolveEmergency() → IDLE
 *   - If both calls missed → _startRecordingStage()
 *
 * RECORDING:
 *   - Ringtone STOPS
 *   - Audio recording STARTS
 *   - Live location tracking starts
 *   - Emergency alert sent to Supabase + backend
 *   - stopSOS() → onSOSEnded() → IDLE
 */

import { getSOSService } from './serviceRegistry';
import { SENSOR_CONFIG } from '../config/sensorConfig';
import AsyncStorage from '@react-native-async-storage/async-storage';

class EscalationService {
  constructor() {
    this.listeners = [];

    this.state = {
      status: 'IDLE',   // 'IDLE' | 'SAFE_CHECK' | 'CALLING' | 'RECORDING'
      countdownMs: 0,
    };

    this._timer = null;
    this._lastEscalationTime = 0;
  }

  // -----------------------------------------------------------
  // SUBSCRIPTIONS
  // -----------------------------------------------------------
  subscribe(listener) {
    this.listeners.push(listener);
    listener(this.state);

    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  // -----------------------------------------------------------
  // MAIN ENTRY POINT — called by SensorEngine on shake detected
  // -----------------------------------------------------------
  processSignal(payload) {
    console.log('🚨 ESCALATION INPUT:', payload);

    const { score, signals } = payload;

    const now = Date.now();
    if (now - this._lastEscalationTime < 2000) {
      console.log(`⚠️ Ignored: within 2s debounce (${now - this._lastEscalationTime}ms ago)`);
      return;
    }

    if (this.state.status !== 'IDLE') {
      console.log(`⚠️ Ignored: already in state "${this.state.status}"`);
      return;
    }

    if (typeof score !== 'number' || score < 10) {
      console.log('❌ Ignored: low score', score);
      return;
    }

    if (!signals || signals.length === 0) {
      console.log('❌ Ignored: no signals');
      return;
    }

    this._lastEscalationTime = now;
    console.log('🔥 VALID EMERGENCY DETECTED → SAFE_CHECK');
    this._startSafeCheckStage();
  }

  // -----------------------------------------------------------
  // STAGE: SAFE_CHECK
  //   Shows "Are you safe?" overlay.
  //   Timeout OR "I need Help" → proceed to CALLING.
  //   "I am Safe" → IDLE (full stop).
  // -----------------------------------------------------------
  async _startSafeCheckStage() {
    if (this.state.status !== 'IDLE') {
      console.log('[Escalation] _startSafeCheckStage() ignored – not IDLE');
      return;
    }

    const durations = await this._loadCountdownDurations();

    console.log(`[Escalation] ⚠️ SAFE_CHECK started (${durations.stage1Ms / 1000}s)`);
    this._setState({
      status: 'SAFE_CHECK',
      countdownMs: durations.stage1Ms,
    });

    // Store stage2Ms so we can pass it to CALLING later
    this._stage2Ms = durations.stage2Ms;

    this._startCountdown(durations.stage1Ms, () => {
      console.log('[Escalation] ⏰ SAFE_CHECK timeout → proceeding to CALLING (no response)');
      // No response = same path as "I need Help"
      this._startCallingStage();
    });
  }

  // Public alias used by the overlay's Stage 1 "Trigger SOS" / timeout path
  // (kept for backward compat with EmergencyOverlay which calls triggerSafeCheck)
  async triggerSafeCheck() {
    return this._startSafeCheckStage();
  }

  // -----------------------------------------------------------
  // STAGE: CALLING
  //   Ringtone plays. 2 call attempts with 30s countdown each.
  //   User answers (safe)  → resolveEmergency().
  //   Both calls missed    → _startRecordingStage().
  // -----------------------------------------------------------
  _startCallingStage() {
    // Guard: only enter CALLING from SAFE_CHECK
    if (this.state.status !== 'SAFE_CHECK') {
      console.log(`[Escalation] _startCallingStage() ignored – status is "${this.state.status}"`);
      return;
    }

    this._clearTimer();
    console.log('[Escalation] 📞 CALLING stage started');
    this._setState({ status: 'CALLING', countdownMs: 0 });

    const sosService = getSOSService();
    if (!sosService || typeof sosService.startCallingFlow !== 'function') {
      console.error('[Escalation] ❌ sosService.startCallingFlow not available → going straight to RECORDING');
      this._startRecordingStage();
      return;
    }

    // Hand off to sosService's call flow.
    // sosService will call back via:
    //   escalationService.onCallsAnswered()  → user confirmed safe
    //   escalationService.onCallsFailed()    → both calls missed → trigger recording
    sosService.startCallingFlow();
  }

  // -----------------------------------------------------------
  // STAGE: RECORDING
  //   Called by sosService after both call attempts are missed.
  //   Ringtone stops (sosService handles that).
  //   Recording + location tracking + Supabase alert start here.
  // -----------------------------------------------------------
  // -----------------------------------------------------------
  // STAGE: RECORDING
  //   Called by sosService after both call attempts are missed.
  //   Ringtone stops (sosService handles that).
  //   Recording + location tracking + Supabase alert start here.
  // -----------------------------------------------------------
  _startRecordingStage() {
    console.log(`[SOS TRACE] EscalationService._startRecordingStage() entered. Current status: "${this.state.status}"`);
    if (this.state.status === 'RECORDING') {
      console.log('[SOS TRACE] Already in RECORDING state — ignoring duplicate call');
      return;
    }

    console.log('[SOS TRACE] 🎙️ RECORDING stage started — setting status to RECORDING');
    this._clearTimer();
    this._setState({ status: 'RECORDING', countdownMs: 0 });

    const sosService = getSOSService();
    if (!sosService || typeof sosService.triggerSOS !== 'function') {
      console.error('[SOS TRACE] ❌ sosService.triggerSOS not available');
      this.resolveEmergency();
      return;
    }

    console.log('[SOS TRACE] EscalationService calling sosService.triggerSOS({ triggerSource: "AUTOMATIC" })...');
    sosService.triggerSOS({ triggerSource: 'AUTOMATIC' })
      .then(alertId => {
        console.log('[SOS TRACE] ✅ EscalationService: triggerSOS succeeded with alertId:', alertId);
      })
      .catch((err) => {
        console.error('[SOS TRACE] ❌ EscalationService: triggerSOS failed:', err?.message || err, err?.stack);
        this.resolveEmergency();
      });
  }

  // -----------------------------------------------------------
  // USER: "I am Safe" (from any stage)
  //   Full stop. No calls. No recording.
  // -----------------------------------------------------------
  resolveEmergency() {
    console.log(`[SOS TRACE] resolveEmergency() called from status: "${this.state.status}"`);
    if (this.state.status === 'IDLE') return;

    console.log(`[SOS TRACE] ✅ User marked safe from "${this.state.status}" – resetting to IDLE`);

    this._clearTimer();
    this._setState({ status: 'IDLE', countdownMs: 0 });
    this._lastEscalationTime = 0;

    // Stop any in-progress call flow or recording
    try {
      const sosService = getSOSService();
      sosService?.cancelCallingFlow?.();
      sosService?.stopSOS?.().catch(() => {});
    } catch (e) { }

    // Reset sensor escalating flag
    try {
      const { sensorEngine } = require('./sensorEngine');
      sensorEngine.resetEscalatingFlag();
    } catch (e) { }
  }

  // -----------------------------------------------------------
  // USER: "I need Help" (from SAFE_CHECK stage)
  //   Skip remaining safe-check countdown, go directly to CALLING.
  // -----------------------------------------------------------
  userIndicatedNeedHelp() {
    console.log(`[SOS TRACE] 🆘 userIndicatedNeedHelp() called. Current status: "${this.state.status}"`);
    this._clearTimer();

    if (this.state.status === 'SAFE_CHECK') {
      console.log('[SOS TRACE] → CALLING stage starting immediately');
      this._startCallingStage();
    } else if (this.state.status === 'IDLE') {
      // Manual trigger from dashboard
      this._setState({ status: 'SAFE_CHECK', countdownMs: 0 });
      this._startCallingStage();
    } else if (this.state.status === 'CALLING') {
      console.log('[SOS TRACE] → Aborting call flow, triggering RECORDING immediately');
      try {
        const sosService = getSOSService();
        if (sosService && typeof sosService.cancelCallingFlow === 'function') {
          sosService.cancelCallingFlow();
        }
      } catch (e) {
        console.warn('[SOS TRACE] Failed to cancel calling flow', e);
      }
      this._startRecordingStage();
    }
  }

  // -----------------------------------------------------------
  // CALLBACKS from sosService
  // -----------------------------------------------------------

  /** Called when user answers a verification call (confirmed safe) */
  onCallsAnswered() {
    console.log('[SOS TRACE] 📞 EscalationService.onCallsAnswered() called → resolving emergency');
    this.resolveEmergency();
  }

  /** Called when both verification calls were missed → escalate to RECORDING */
  onCallsFailed() {
    console.log(`[SOS TRACE] 📞 EscalationService.onCallsFailed() called. Current status: "${this.state.status}"`);
    if (this.state.status !== 'IDLE' && this.state.status !== 'RECORDING') {
      this._startRecordingStage();
    } else {
      console.warn(`[SOS TRACE] EscalationService.onCallsFailed() forced recording stage trigger`);
      this._startRecordingStage();
    }
  }

  /** Called when the active SOS recording session ends */
  onSOSEnded() {
    console.log(`[SOS TRACE] EscalationService.onSOSEnded() called. Current status: "${this.state.status}"`);
    if (this.state.status !== 'RECORDING') return;

    console.log('[Escalation] SOS ended – returning to IDLE');
    this._clearTimer();
    this._setState({ status: 'IDLE', countdownMs: 0 });
    this._lastEscalationTime = 0;

    try {
      const { sensorEngine } = require('./sensorEngine');
      sensorEngine.resetEscalatingFlag();
    } catch (e) { }
  }

  // -----------------------------------------------------------
  // INTERNALS
  // -----------------------------------------------------------
  _setState(partial) {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach(fn => fn(this.state));
  }

  _clearTimer() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  _startCountdown(totalMs, onComplete) {
    this._clearTimer();
    const TICK_MS = 1000;

    console.log(`[Escalation] ⏱️ Countdown started (${totalMs / 1000}s)`);

    this._timer = setInterval(() => {
      const remaining = this.state.countdownMs - TICK_MS;

      if (remaining <= 0) {
        this._clearTimer();
        this._setState({ countdownMs: 0 });
        console.log('[Escalation] ⏱️ Countdown finished');
        onComplete();
      } else {
        this._setState({ countdownMs: remaining });
        if (remaining % 5000 === 0 || remaining < 5000) {
          console.log(`[Escalation] ⏱️ ${(remaining / 1000).toFixed(0)}s remaining`);
        }
      }
    }, TICK_MS);
  }

  async _loadCountdownDurations() {
    try {
      const stored = await AsyncStorage.getItem('@lumiiring_auto_sos_settings');
      if (stored) {
        const config = JSON.parse(stored);
        return {
          stage1Ms: (config.stage1CountdownSec ?? SENSOR_CONFIG.STAGE1_COUNTDOWN_SEC) * 1000,
          stage2Ms: (config.stage2CountdownSec ?? SENSOR_CONFIG.STAGE2_COUNTDOWN_SEC) * 1000,
        };
      }
    } catch (e) { }

    return {
      stage1Ms: SENSOR_CONFIG.STAGE1_COUNTDOWN_SEC * 1000,
      stage2Ms: SENSOR_CONFIG.STAGE2_COUNTDOWN_SEC * 1000,
    };
  }
}

export const escalationService = new EscalationService();