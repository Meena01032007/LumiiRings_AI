import app, { logAllRoutes } from './app.js';
import { env } from './config/env.js';

console.log('[Startup] INDEX.JS LOADED');

console.log('\n==========================================================');
console.log('[Startup] DOCKER CONTAINER RUNTIME AUDIT');
console.log('==========================================================');
console.log(`• Current Working Directory : ${process.cwd()}`);
console.log(`• Node Version              : ${process.version}`);
console.log(`• Docker Working Directory  : ${process.cwd()}`);
console.log(`• Entry File                : src/index.js`);
console.log(`• NODE_ENV                  : ${env.NODE_ENV}`);
console.log(`• PORT                      : ${env.PORT}`);
console.log(`• HOST                      : ${env.HOST}`);
console.log(`• SUPABASE_URL Configured   : ${Boolean(env.SUPABASE_URL)} (${env.SUPABASE_URL ? env.SUPABASE_URL.substring(0, 30) + '...' : 'MISSING'})`);
console.log(`• SUPABASE_KEY Configured   : ${Boolean(env.SUPABASE_KEY)}`);
console.log(`• JWT_SECRET Configured     : ${Boolean(env.JWT_SECRET)}`);
console.log(`• INTERNAL_API_KEY Config   : ${Boolean(env.INTERNAL_API_KEY)} (Value: ${env.INTERNAL_API_KEY})`);
console.log(`• TELEGRAM_BOT_TOKEN        : ${Boolean(env.TELEGRAM_BOT_TOKEN)}`);
console.log(`• TELEGRAM_AUTH_CHAT_ID     : ${env.TELEGRAM_AUTH_CHAT_ID || 'Not set'}`);
console.log('==========================================================\n');

logAllRoutes();

app.listen(env.PORT, '0.0.0.0', () => {
  console.log('[Startup] SERVER STARTED');
  console.log(`safety-backend listening on http://0.0.0.0:${env.PORT}`);
});
