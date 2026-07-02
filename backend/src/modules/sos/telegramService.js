import { createClient } from '@supabase/supabase-js';
import { env } from '../../config/env.js';
import {
  sendTelegramAudioFromUrl,
  sendTelegramMessage,
} from '../../utils/telegram.js';

let supabase = null;

function getSupabaseClient() {
  if (supabase) return supabase;

  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) {
    return null;
  }

  supabase = createClient(env.SUPABASE_URL, env.SUPABASE_KEY);
  return supabase;
}

function formatTimestamp(dateStr) {
  const date = dateStr ? new Date(dateStr) : new Date();
  if (isNaN(date.getTime())) return dateStr || 'Unknown time';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(date.getDate()).padStart(2, '0');
  const month = months[date.getMonth()];
  const year = date.getFullYear();

  let hours = date.getHours();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const hh = String(hours).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');

  let tz = 'IST';
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(date);
    const tzPart = parts.find(p => p.type === 'timeZoneName');
    if (tzPart && tzPart.value) {
      tz = tzPart.value;
    }
  } catch (e) { }

  return `${day} ${month} ${year}, ${hh}:${mm}:${ss} ${ampm} ${tz}`;
}

function resolveUsername(profile) {
  return profile?.username || 'User';
}

function buildSosMessage({ event_type, username, tracking_url, audio_url, created_at, trigger_source, message, latitude, longitude }) {
  if (event_type === 'ENDED') {
    return [
      '✅ SOS ENDED',
      `User: ${username}`,
      `Time: ${created_at}`,
      `Live Tracking: ${tracking_url}`,
    ].join('\n');
  }

  if (message) {
    return message;
  }

  const timestamp = formatTimestamp(created_at);
  const locationLink = (latitude && longitude)
    ? `https://maps.google.com/?q=${latitude},${longitude}`
    : tracking_url || 'https://maps.google.com/?q=0,0';
  const audioStr = audio_url || 'Pending...';

  return `🚨🚨🚨 ALERT 🚨🚨🚨\n\n⚠️⚠️⚠️ ${username} is in danger ⚠️⚠️⚠️\n\n🕒 Timestamp: ${timestamp}\n\n📍 Live Location:\n${locationLink}\n\n🎤 Audio Recording:\n${audioStr}\n\nPlease check on them immediately.`;
}

async function getProfile(client, userId) {
  const { data, error } = await client
    .from('profiles')
    .select('username')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.warn('[SOS Telegram] Failed to load profile:', error.message);
  }

  return data;
}

async function getTrustedContacts(client, userId) {
  const { data, error } = await client
    .from('trusted_contacts')
    .select('name, telegram_id')
    .eq('user_id', userId);

  if (error) {
    throw new Error(`Trusted contacts fetch failed: ${error.message}`);
  }

  const seen = new Set();
  return (data || [])
    .map((contact) => ({
      name: contact.name || '',
      chatId: String(contact.telegram_id || '').trim(),
    }))
    .filter((recipient) => {
      if (!recipient.chatId || seen.has(recipient.chatId)) return false;
      seen.add(recipient.chatId);
      return true;
    });
}

export async function sendSosTelegramAlert(alertPayload) {
  const client = getSupabaseClient();

  if (!client) {
    return {
      sent: 0,
      failed: 1,
      total: 0,
      errors: [{ error: 'Supabase is not configured on the backend.' }],
    };
  }

  if (!env.TELEGRAM_BOT_TOKEN) {
    console.warn('[Telegram] Bot token not configured.');
    return {
      sent: 0,
      failed: 1,
      total: 0,
      errors: [{ error: 'Telegram bot token is not configured on the backend.' }],
    };
  }

  try {
    const [profile, recipients] = await Promise.all([
      getProfile(client, alertPayload.user_id),
      getTrustedContacts(client, alertPayload.user_id),
    ]);

    console.log(`[SOS Telegram] Trusted contacts with Telegram IDs: ${recipients.length}`);

    if (!recipients.length) {
      return {
        sent: 0,
        failed: 0,
        total: 0,
        errors: [{ error: 'No trusted contacts with Telegram IDs found.' }],
      };
    }

    const username = resolveUsername(profile);
    const message = buildSosMessage({ ...alertPayload, username });
    console.log('[SOS Telegram] Sending SOS Telegram alerts for:', alertPayload.alert_id);

    const results = await Promise.allSettled(
      recipients.map(async (recipient) => {
        await sendTelegramMessage(recipient.chatId, message);

        let audioError = null;
        if (alertPayload.audio_url) {
          try {
            await sendTelegramAudioFromUrl(
              recipient.chatId,
              alertPayload.audio_url,
              `SOS audio from ${username}`
            );
          } catch (error) {
            audioError = error.message || 'Telegram audio delivery failed.';
            console.warn('[SOS Telegram] Audio link delivery failed:', recipient.chatId, audioError);
          }
        }

        return {
          chatId: recipient.chatId,
          name: recipient.name,
          audioError,
        };
      })
    );

    const sent = results.filter((result) => result.status === 'fulfilled').length;
    const errors = results
      .map((result, index) => ({ result, recipient: recipients[index] }))
      .filter(({ result }) => result.status === 'rejected')
      .map(({ result, recipient }) => ({
        chatId: recipient.chatId,
        name: recipient.name,
        error: result.reason?.message || 'Telegram message delivery failed.',
      }));

    return {
      alert_id: alertPayload.alert_id,
      user_id: alertPayload.user_id,
      sent,
      failed: errors.length,
      total: recipients.length,
      errors,
    };
  } catch (error) {
    console.error('[SOS Telegram] Delivery failed:', error);
    return {
      alert_id: alertPayload.alert_id,
      user_id: alertPayload.user_id,
      sent: 0,
      failed: 1,
      total: 0,
      errors: [{ error: error.message || 'Telegram delivery failed.' }],
    };
  }
}
