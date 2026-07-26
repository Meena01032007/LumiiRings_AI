import express from 'express';
import { z } from 'zod';
import { ok } from '../../utils/http.js';
import { validate } from '../../utils/validate.js';
import { sendSosTelegramAlert } from './telegramService.js';
import { liveTrackingStore } from './liveTrackingStore.js';
import { createClient } from '@supabase/supabase-js';
import { env } from '../../config/env.js';

const router = express.Router();
const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_KEY);

const getTrackingUrl = (req, alertId) => {
  const host = req.get('host');
  const protocol = req.protocol || 'http';
  return `${protocol}://${host}/live/${alertId}`;
};

const startSchema = z.object({
  alert_id: z.string().uuid(),
  user_id: z.string().uuid(),
  destination: z.any().optional(),
  trigger_source: z.enum(['MANUAL', 'AUTOMATIC']).optional().default('MANUAL'),
  message: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

router.post('/start', async (req, res, next) => {
  try {
    console.log('[SOS Route] /start request received:', req.body);
    const payload = validate(startSchema, req.body);
    liveTrackingStore.startSession(payload.alert_id, {
      user_id: payload.user_id,
      destination: payload.destination,
    });

    const tracking_url = getTrackingUrl(req, payload.alert_id);
    const result = await sendSosTelegramAlert({
      ...payload,
      event_type: 'STARTED',
      trigger_source: payload.trigger_source || 'MANUAL',
      tracking_url,
      created_at: new Date().toISOString(),
    });

    console.log('[SOS Route] /start success:', result);
    return ok(req, res, { session: payload.alert_id, telegram: result });
  } catch (err) {
    console.error('[SOS Route] ❌ /start error:', err?.message || err, err?.stack);
    return next(err);
  }
});

const chunkSchema = z.object({
  alert_id: z.string().uuid(),
  chunk_number: z.number(),
  audio_url: z.string().url(),
  timestamp: z.string().optional(),
  message: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

router.post('/chunk', async (req, res, next) => {
  try {
    const payload = validate(chunkSchema, req.body);
    const session = liveTrackingStore.getSession(payload.alert_id);
    const tracking_url = getTrackingUrl(req, payload.alert_id);

    const result = await sendSosTelegramAlert({
      alert_id: payload.alert_id,
      user_id: session?.user_id, // Might be undefined if store restarted, but best effort
      event_type: 'UPDATE',
      chunk_number: payload.chunk_number,
      audio_url: payload.audio_url,
      tracking_url,
      created_at: payload.timestamp || new Date().toISOString(),
      message: payload.message,
      latitude: payload.latitude,
      longitude: payload.longitude,
    });

    return ok(req, res, result);
  } catch (err) {
    return next(err);
  }
});

const locationSchema = z.object({
  alert_id: z.string().uuid(),
  latitude: z.number(),
  longitude: z.number(),
});

router.post('/location', async (req, res, next) => {
  try {
    const payload = validate(locationSchema, req.body);
    
    console.log(`Received GPS:\nLatitude: ${payload.latitude}\nLongitude: ${payload.longitude}`);
    
    liveTrackingStore.updateLocation(payload.alert_id, payload.latitude, payload.longitude);
    const session = liveTrackingStore.getSession(payload.alert_id);
    
    console.log(`Stored GPS:\nLatitude: ${session?.currentLocation?.latitude}\nLongitude: ${session?.currentLocation?.longitude}`);
    
    const broadcastPayload = {
      latitude: payload.latitude,
      longitude: payload.longitude,
      timestamp: new Date().toISOString(),
    };
    
    console.log(`Returned GPS:\nLatitude: ${broadcastPayload.latitude}\nLongitude: ${broadcastPayload.longitude}`);
    
    // Broadcast via Supabase Realtime
    await supabase.channel(`sos-${payload.alert_id}`).send({
      type: 'broadcast',
      event: 'location_update',
      payload: broadcastPayload,
    });

    return ok(req, res, { updated: true });
  } catch (err) {
    return next(err);
  }
});

const stopSchema = z.object({
  alert_id: z.string().uuid(),
  message: z.string().optional(),
});

router.post(['/stop', '/end'], async (req, res, next) => {
  try {
    const payload = validate(stopSchema, req.body);
    const session = liveTrackingStore.getSession(payload.alert_id);
    liveTrackingStore.endSession(payload.alert_id);
    
    const tracking_url = getTrackingUrl(req, payload.alert_id);
    const result = await sendSosTelegramAlert({
      alert_id: payload.alert_id,
      user_id: session?.user_id,
      event_type: 'ENDED',
      tracking_url,
      created_at: new Date().toISOString(),
      message: payload.message,
    });

    return ok(req, res, result);
  } catch (err) {
    return next(err);
  }
});

const sendTelegramSchema = z.object({
  alert_id: z.string().uuid().optional(),
  user_id: z.string().uuid().optional(),
  event_type: z.enum(['STARTED', 'UPDATE', 'ENDED']).optional().default('STARTED'),
  trigger_source: z.enum(['MANUAL', 'AUTOMATIC']).optional().default('MANUAL'),
  chunk_number: z.number().optional(),
  audio_url: z.string().optional(),
  message: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

router.post('/send-telegram', async (req, res, next) => {
  try {
    const payload = validate(sendTelegramSchema, req.body);
    const tracking_url = payload.alert_id ? getTrackingUrl(req, payload.alert_id) : undefined;
    const result = await sendSosTelegramAlert({
      ...payload,
      tracking_url: req.body.tracking_url || tracking_url,
      created_at: req.body.created_at || req.body.timestamp || new Date().toISOString(),
    });
    return ok(req, res, result);
  } catch (err) {
    return next(err);
  }
});

export default router;

