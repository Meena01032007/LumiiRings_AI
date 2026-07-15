import dotenv from 'dotenv';

// Load .env from the current working directory.
// In local dev this loads backend/.env when running from the backend folder.
// In Docker, Compose injects all variables directly into process.env,
// so dotenv.config() is a safe no-op (it does not overwrite existing vars).
dotenv.config();

const supabaseUrl = (process.env.SUPABASE_URL ?? '').trim();
const supabaseKey = (process.env.SUPABASE_KEY ?? process.env.SUPABASE_SERVICE_KEY ?? process.env.SUPABASE_ANON_KEY ?? '').trim();

if (!supabaseUrl || !supabaseKey) {
  console.error('[Config] ❌ SUPABASE_URL or SUPABASE_KEY is missing. Check your .env file or Docker environment.');
  console.error('[Config]    SUPABASE_URL present:', !!supabaseUrl);
  console.error('[Config]    SUPABASE_KEY present:', !!supabaseKey);
  process.exit(1);
}

const telegramAuthChatId = (process.env.TELEGRAM_AUTH_CHAT_ID ?? '').trim();

if (!telegramAuthChatId) {
  console.warn('[Config] ⚠️  TELEGRAM_AUTH_CHAT_ID is not set. OTP delivery via Telegram may fail.');
}

console.log('[Config] ✅ Supabase configured');
console.log('[Config] ✅ Telegram configured:', !!process.env.TELEGRAM_BOT_TOKEN);

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  PORT: Number(process.env.PORT ?? 4000),
  HOST: process.env.HOST ?? '0.0.0.0',
  JWT_SECRET: process.env.JWT_SECRET ?? 'change-me-in-prod',
  INTERNAL_API_KEY: (process.env.INTERNAL_API_KEY ?? process.env.JWT_SECRET ?? 'change-me-in-prod').trim(),
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? '*',
  TELEGRAM_BOT_TOKEN: (process.env.TELEGRAM_BOT_TOKEN ?? '').trim(),
  TELEGRAM_BOT_USERNAME: (process.env.TELEGRAM_BOT_USERNAME ?? 'Lummiring_bot').trim(),
  TELEGRAM_AUTH_CHAT_ID: telegramAuthChatId,
  SUPABASE_URL: supabaseUrl,
  SUPABASE_KEY: supabaseKey,
};
