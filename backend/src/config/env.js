import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const telegramDefaultChatId = (process.env.TELEGRAM_DEFAULT_CHAT_ID ?? '5984921811').trim();
const telegramAuthChatId = (process.env.TELEGRAM_AUTH_CHAT_ID ?? '5875159397').trim();

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  PORT: Number(4000),
  HOST: process.env.HOST ?? '0.0.0.0',
  JWT_SECRET: process.env.JWT_SECRET ?? 'change-me-in-prod',
  INTERNAL_API_KEY: (process.env.INTERNAL_API_KEY ?? process.env.JWT_SECRET ?? 'change-me-in-prod').trim(),
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? '*',
  TELEGRAM_BOT_TOKEN: (process.env.TELEGRAM_BOT_TOKEN ?? '').trim(),
  TELEGRAM_BOT_USERNAME: (process.env.TELEGRAM_BOT_USERNAME ?? 'Lummiring_bot').trim(),
  TELEGRAM_AUTH_CHAT_ID: telegramAuthChatId,
  TELEGRAM_DEFAULT_CHAT_ID: telegramDefaultChatId,
  SUPABASE_URL: (process.env.SUPABASE_URL ?? '').trim(),
  SUPABASE_KEY: (process.env.SUPABASE_KEY ?? process.env.SUPABASE_SERVICE_KEY ?? process.env.SUPABASE_ANON_KEY ?? '').trim(),
};
