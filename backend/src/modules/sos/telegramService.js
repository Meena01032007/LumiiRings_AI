import { createClient } from '@supabase/supabase-js';
import { env } from '../../config/env.js';
import { sendTelegramMessage } from '../../utils/telegram.js';

let supabase = null;

function getSupabaseClient() {
  if (supabase) return supabase;

  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) {
    return null;
  }

  supabase = createClient(env.SUPABASE_URL, env.SUPABASE_KEY);
  return supabase;
}

function resolveUsername(profile) {
  return profile?.username || 'User';
}

function buildSosMessage({ event_type, username, audio_url, created_at, trigger_source, latitude, longitude }) {
  const locationLink = (latitude !== undefined && latitude !== null && longitude !== undefined && longitude !== null)
    ? `https://www.google.com/maps?q=${latitude},${longitude}`
    : 'https://www.google.com/maps?q=0,0';
  const audioStr = audio_url || 'Pending...';

  if (event_type === 'ENDED') {
    return [
      '✅ SOS ENDED',
      '',
      `${username} is no longer in emergency mode.`,
      '',
      'End Time:',
      `${created_at}`
    ].join('\n');
  }

  if (event_type === 'UPDATE') {
    return [
      '🚨 SOS UPDATE 🚨',
      '',
      `${username} is still in danger.`,
      '',
      'Time:',
      `${created_at}`,
      '',
      'Latest Audio:',
      `${audioStr}`,
      '',
      'Live Location:',
      `${locationLink}`
    ].join('\n');
  }

  if (String(trigger_source || '').toUpperCase() === 'AUTOMATIC') {
    return [
      '🚨 AUTOMATIC SOS ALERT 🚨',
      '',
      `${username} is in danger and needs your help.`,
      '',
      'Automatic emergency detection has been triggered.',
      '',
      'Time:',
      `${created_at}`,
      '',
      'Live Location:',
      `${locationLink}`,
      '',
      'Audio Recording:',
      `${audioStr}`,
      '',
      'Please respond immediately.'
    ].join('\n');
  }

  return [
    '🚨 SOS ALERT 🚨',
    '',
    `${username} is in danger and needs your help.`,
    '',
    'Time:',
    `${created_at}`,
    '',
    'Live Location:',
    `${locationLink}`,
    '',
    'Audio Recording:',
    `${audioStr}`,
    '',
    'Please respond immediately.'
  ].join('\n');
}

async function getProfile(client, userId) {
  if (!userId) return null;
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
  if (!userId) {
    console.warn('[SOS Telegram] getTrustedContacts: userId is null/undefined — cannot fetch contacts');
    return [];
  }
  const { data, error } = await client
    .from('trusted_contacts')
    .select('name, telegram_id')
    .eq('user_id', userId);

  if (error) {
    console.error('[SOS Telegram] ❌ Supabase error fetching trusted_contacts:');
    console.error('  message:', error.message);
    console.error('  code:', error.code);
    console.error('  details:', error.details);
    console.error('  hint:', error.hint);
    throw new Error(`Trusted contacts fetch failed: ${error.message}`);
  }

  console.log(`[SOS Telegram] trusted_contacts raw rows for user ${userId}:`, data?.length ?? 0);
  if (data) {
    data.forEach((c, i) => {
      console.log(`  [${i}] name=${c.name}, telegram_id=${c.telegram_id}`);
    });
  }

  const seen = new Set();
  const recipients = (data || [])
    .map((contact) => ({
      name: contact.name || '',
      chatId: String(contact.telegram_id || '').trim(),
    }))
    .filter((recipient) => {
      if (!recipient.chatId) {
        console.warn(`[SOS Telegram] Skipping contact "${recipient.name}" — no telegram_id`);
        return false;
      }
      if (seen.has(recipient.chatId)) {
        console.warn(`[SOS Telegram] Skipping duplicate chatId: ${recipient.chatId}`);
        return false;
      }
      seen.add(recipient.chatId);
      return true;
    });

  return recipients;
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
    let userId = alertPayload.user_id;
    let latestSosRecord = null;

    if (alertPayload.alert_id) {
      const { data } = await client
        .from('sos_alerts')
        .select('*')
        .eq('id', alertPayload.alert_id)
        .maybeSingle();
      if (data) {
        latestSosRecord = data;
        if (!userId) userId = data.user_id;
      }
    }

    if (!latestSosRecord && userId) {
      const { data } = await client
        .from('sos_alerts')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1);
      if (data && data.length > 0) {
        latestSosRecord = data[0];
      }
    }

    const [profile, recipients] = await Promise.all([
      getProfile(client, userId),
      getTrustedContacts(client, userId),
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
    const latitude = alertPayload.latitude ?? latestSosRecord?.latitude;
    const longitude = alertPayload.longitude ?? latestSosRecord?.longitude;
    const audioUrl = alertPayload.audio_url ?? latestSosRecord?.audio_url;
    const createdAt = alertPayload.created_at ?? alertPayload.timestamp ?? latestSosRecord?.created_at ?? new Date().toISOString();
    const triggerSource = alertPayload.trigger_source ?? latestSosRecord?.trigger_source ?? 'MANUAL';

    const message = buildSosMessage({
      event_type: alertPayload.event_type,
      username,
      audio_url: audioUrl,
      created_at: createdAt,
      trigger_source: triggerSource,
      latitude,
      longitude,
    });

    console.log('[SOS Telegram] Sending SOS Telegram alerts for:', alertPayload.alert_id || latestSosRecord?.id);

    const results = await Promise.allSettled(
      recipients.map(async (recipient) => {
        try {
          await sendTelegramMessage(recipient.chatId, message);
          console.log(`[Telegram] ✅ Message sent to chatId=${recipient.chatId} (${recipient.name})`);
          return { chatId: recipient.chatId, name: recipient.name };
        } catch (err) {
          console.error(`[Telegram] ❌ Failed to send to chatId=${recipient.chatId} (${recipient.name})`);
          console.error('  error.message:', err?.message);
          console.error('  error.code:', err?.code);
          console.error('  error.stack:', err?.stack);
          throw err;
        }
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
      alert_id: alertPayload.alert_id || latestSosRecord?.id || null,
      user_id: userId,
      sent,
      failed: errors.length,
      total: recipients.length,
      errors,
    };
  } catch (error) {
    console.error('[SOS Telegram] ❌ Delivery failed:');
    console.error('  error.message:', error?.message);
    console.error('  error.code:', error?.code);
    console.error('  error.stack:', error?.stack);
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

