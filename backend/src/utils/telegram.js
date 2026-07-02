import { env } from '../config/env.js';

export function assertTelegramConfigured() {
  if (!env.TELEGRAM_BOT_TOKEN) {
    console.warn('[Telegram] Bot token not configured.');
    const err = new Error('Telegram bot token is not configured');
    err.statusCode = 503;
    err.code = 'TELEGRAM_NOT_CONFIGURED';
    throw err;
  }
}

export async function sendTelegramMessage(chatId, text) {
  assertTelegramConfigured();

  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });

  if (!response.ok) {
    let details = 'Telegram message could not be sent';
    try {
      const payload = await response.json();
      details = payload.description ?? details;
    } catch {
      // Ignore malformed Telegram error bodies.
    }

    const err = new Error(details);
    err.statusCode = 502;
    err.code = 'TELEGRAM_SEND_FAILED';
    throw err;
  }
}

export async function sendTelegramAudio(chatId, { buffer, filename, mimetype, caption }) {
  assertTelegramConfigured();

  const formData = new FormData();
  formData.append('chat_id', chatId);
  if (caption) {
    formData.append('caption', caption);
  }
  formData.append(
    'audio',
    new Blob([buffer], { type: mimetype ?? 'audio/mp4' }),
    filename ?? 'sos-audio.mp4'
  );

  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendAudio`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    let details = 'Telegram audio could not be sent';
    try {
      const payload = await response.json();
      details = payload.description ?? details;
    } catch {
      // Ignore malformed Telegram error bodies.
    }

    const err = new Error(details);
    err.statusCode = 502;
    err.code = 'TELEGRAM_AUDIO_SEND_FAILED';
    throw err;
  }
}

export async function sendTelegramAudioFromUrl(chatId, audioUrl, caption) {
  assertTelegramConfigured();

  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendAudio`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      audio: audioUrl,
      caption: caption,
    }),
  });

  if (!response.ok) {
    let details = 'Telegram audio URL could not be sent';
    try {
      const payload = await response.json();
      details = payload.description ?? details;
      console.error(`Telegram API Error: [${response.status}] ${details}`, payload);
    } catch {
      console.error(`Telegram API Error: [${response.status}]`, details);
    }

    const err = new Error(details);
    err.statusCode = 502;
    err.code = 'TELEGRAM_AUDIO_URL_SEND_FAILED';
    throw err;
  }
}
