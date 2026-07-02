/**
 * EmergencyEscalationOverlay – Compatibility re-export.
 *
 * This file previously contained a duplicate of EmergencyOverlay.
 * In Phase 2, all escalation overlay logic is consolidated into
 * EmergencyOverlay.js to prevent duplication and ensure a single
 * source of truth.
 *
 * This re-export preserves any existing imports without breaking changes.
 */
export { default } from './EmergencyOverlay';
