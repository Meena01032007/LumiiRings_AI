import express from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../../config/env.js';
import {
  createAlert,
  listAlertsByUser,
  updateSession
} from '../../utils/inMemoryStore.js';
import { ok, notFound } from '../../utils/http.js';
import {
  sendTelegramAudio,
  sendTelegramAudioFromUrl,
  sendTelegramMessage
} from '../../utils/telegram.js';
import { validate } from '../../utils/validate.js';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegStatic from 'ffmpeg-static';
import { createClient } from '@supabase/supabase-js';

ffmpeg.setFfmpegPath(ffmpegStatic);

let supabase = null;
if (env.SUPABASE_URL && env.SUPABASE_KEY) {
  supabase = createClient(env.SUPABASE_URL, env.SUPABASE_KEY);
} else {
  console.warn('Supabase not configured');
}

const router = express.Router();

console.log("ALERTS ROUTER LOADED");

/* ================= DISPATCH SYSTEM ================= */
async function dispatchSOSAlert(alertId, user_id, session_id) {
  try {
    console.log("SOS DISPATCH START");
    
    let contacts = [];
    if (supabase) {
      const { data, error } = await supabase
        .from('emergency_contacts')
        .select('*, profiles(expo_push_token)')
        .eq('user_id', user_id);
      
      if (error) {
        console.error("Error fetching contacts:", error);
      } else if (data) {
        contacts = data;
      }
    }
    
    console.log("CONTACTS FETCHED", JSON.stringify(contacts));

    const validTokens = [];
    contacts.forEach(contact => {
      const token = contact.expo_push_token || contact.profiles?.expo_push_token;
      if (token && typeof token === 'string' && token.startsWith('ExponentPushToken')) {
        validTokens.push(token);
      }
    });

    console.log(`EXPO TOKENS FOUND (${validTokens.length})`);

    if (validTokens.length > 0) {
      const pushMessages = validTokens.map(token => ({
        to: token,
        title: "URGENT: SOS Alert!",
        body: "A contact has triggered an emergency SOS.",
        data: { alertId, sessionId: session_id }
      }));

      try {
        const response = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            'Accept': 'application/json',
            'Accept-encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(pushMessages)
        });
        
        const result = await response.json();
        console.log("PUSH SENT RESPONSE", JSON.stringify(result));

        const failedTokens = [];
        if (result && result.data && Array.isArray(result.data)) {
          result.data.forEach((ticket, i) => {
            if (ticket.status === 'error') {
              failedTokens.push({ token: pushMessages[i].to, message: ticket.message, details: ticket.details });
              
              if (ticket.details && ticket.details.error === 'DeviceNotRegistered') {
                console.log(`Token ${pushMessages[i].to} is no longer registered. Proceeding to delete from DB.`);
                if (supabase) {
                   supabase.from('profiles').update({ expo_push_token: null }).eq('expo_push_token', pushMessages[i].to).then();
                }
              }
            }
          });
        }
        
        if (failedTokens.length > 0) {
          console.log("FAILED TOKENS", JSON.stringify(failedTokens));
        }
      } catch (pushError) {
        console.error("Expo Push API Critical Failure:", pushError);
      }
    } else {
      console.warn("If token count = 0 -> fix DB or frontend saving");
    }

    console.log("SOS DISPATCH COMPLETE");
  } catch (err) {
    console.error("Error in dispatchSOSAlert:", err);
  }
}

// 4. VERIFY REALTIME & SUBSCRIBE
if (supabase) {
  supabase
    .channel('sos-alerts-inserts')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'sos_alerts' },
      (payload) => {
        const alert = payload.new;
        dispatchSOSAlert(alert.id, alert.user_id, alert.session_id);
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        console.log("Subscribed to Realtime INSERTs on sos_alerts table");
      }
    });
}

const uploadDisk = multer({ dest: os.tmpdir() });
const upload = multer({ storage: multer.memoryStorage() });

/* ================= TEST AUDIO ROUTE ================= */
router.get('/audio-test', (req, res) => res.json({ ok: true }));

/* ================= CONTINUOUS AUDIO UPLOAD ================= */
router.post('/audio', uploadDisk.single('audio'), async (req, res, next) => {
  try {
    const { alertId, clipNumber } = req.body;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ success: false, error: 'No audio file provided' });
    }

    let audioUrl = null;
    const baseFileName = `alert-${alertId}-clip-${clipNumber}-${Date.now()}`;
    const mp3FilePath = path.join(os.tmpdir(), `${baseFileName}.mp3`);

    // Convert m4a to mp3
    await new Promise((resolve, reject) => {
      ffmpeg(file.path)
        .toFormat('mp3')
        .on('end', resolve)
        .on('error', reject)
        .save(mp3FilePath);
    });

    if (supabase) {
      const fileBuffer = await fs.readFile(mp3FilePath);
      const { data, error } = await supabase.storage
        .from('sos-audio')
        .upload(`${baseFileName}.mp3`, fileBuffer, {
          contentType: 'audio/mp3'
        });

      if (!error) {
        const { data: publicData } = supabase.storage.from('sos-audio').getPublicUrl(`${baseFileName}.mp3`);
        audioUrl = publicData.publicUrl;
      } else {
        console.error('Supabase audio upload error:', error);
      }
    }

    // Cleanup temp files
    await fs.unlink(file.path).catch(console.error);
    await fs.unlink(mp3FilePath).catch(console.error);

    return res.json({ success: true, data: { audioUrl } });
  } catch (err) {
    return next(err);
  }
});

/* ================= SCHEMAS ================= */
const createEmergencySessionSchema = z.object({
  sensorDataSummary: z.string().optional(),
});

const updateEmergencySessionSchema = z.object({
  user_id: z.string().uuid().optional(),
  start_time: z.string().optional(),
  end_time: z.string().optional(),
  status: z.string().optional(),
  current_lat: z.number().optional(),
  current_long: z.number().optional(),
  destination_lat: z.number().optional(),
  destination_long: z.number().optional(),
  safe_check_status: z.string().optional(),
  sos_status: z.string().optional(),
  call_attempts: z.number().optional(),
});

/* ================= CREATE SESSION ================= */
router.post('/emergency-sessions', async (req, res, next) => {
  try {
    const payload = validate(createEmergencySessionSchema, req.body);

    const { data, error } = await supabase
      .from('monitoring_sessions')
      .insert({
        user_id: req.user.sub,
        status: 'ACTIVE',
        start_time: new Date().toISOString(),
        ...payload,
      })
      .select();

    if (error) throw error;

    const row = Array.isArray(data) ? data[0] : data;

    if (!row) {
      return next(new Error('Failed to create session'));
    }

    return ok(req, res, row, 201);
  } catch (err) {
    return next(err);
  }
});

/* ================= UPDATE SESSION ================= */
router.patch('/emergency-sessions/:id', async (req, res, next) => {
  try {
    // normalize camelCase
    if (req.body.safeCheckStatus !== undefined) {
      req.body.safe_check_status = req.body.safeCheckStatus;
      delete req.body.safeCheckStatus;
    }

    if (req.body.sosStatus !== undefined) {
      req.body.sos_status = req.body.sosStatus;
      delete req.body.sosStatus;
    }

    if (req.body.callAttempts !== undefined) {
      req.body.call_attempts = req.body.callAttempts;
      delete req.body.callAttempts;
    }

    const payload = validate(updateEmergencySessionSchema, req.body);

    const updateData = {};
    Object.keys(payload).forEach((key) => {
      if (payload[key] !== undefined) {
        updateData[key] = payload[key];
      }
    });

    const { data, error } = await supabase
      .from('monitoring_sessions')
      .update(updateData)
      .eq('id', req.params.id)
      .select();

    if (error) throw error;

    const row = Array.isArray(data) ? data[0] : data;

    if (!row) {
      return notFound(req, res, 'Emergency session not found');
    }

    return res.json({ success: true, data: row });
  } catch (err) {
    return next(err);
  }
});

/* ================= MANUAL SOS ================= */
router.post('/manual-sos', upload.single('audio'), async (req, res, next) => {
  try {
    const payload = validate(z.object({
      sessionId: z.string().optional(),
      message: z.string().optional(),
      recipients: z.array(z.object({
        name: z.string().optional(),
        chatId: z.string()
      })).optional()
    }), req.body);

    const recipients = payload.recipients ?? [];

    const alert = createAlert(req.user.sub, {
      type: 'manual_sos',
      message: payload.message ?? 'User is in danger',
      recipients
    });

    if (payload.sessionId) {
      updateSession(payload.sessionId, { escalated: true });
    }

    return ok(req, res, alert, 201);
  } catch (err) {
    return next(err);
  }
});

/* ================= SOS ENDPOINT ================= */
router.post('/sos', async (req, res, next) => {
  try {
    const { user_id, session_id, message, current_lat, current_long } = req.body;
    let alertId = null;
    let row = null;

    if (supabase) {
      const { data, error } = await supabase
        .from('sos_alerts')
        .insert({ user_id, session_id, current_lat, current_long })
        .select()
        .single();
      
      if (error) throw error;
      row = data;
      alertId = data.id;
      
      // Do not await to avoid blocking the SOS response. 
      // This guarantees an immediate 201 response.
      dispatchSOSAlert(alertId, user_id, session_id).catch(console.error);
    }

    return res.status(201).json({ success: true, data: row });
  } catch (err) {
    return next(err);
  }
});

/* ================= ML ESCALATION ================= */
router.post('/ml-escalation', (req, res) => {
  const alert = createAlert(req.user.sub, {
    type: 'ml_escalation',
    ...req.body
  });

  return ok(req, res, alert, 201);
});

/* ================= HISTORY ================= */
router.get('/history', (req, res) => {
  return ok(req, res, listAlertsByUser(req.user.sub));
});

export default router;