import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

dotenv.config({ path: fileURLToPath(new URL('./.env', import.meta.url)) });

const botToken = process.env.TELEGRAM_BOT_TOKEN;

if (!botToken) {
  console.error('[Telegram] Bot token not configured.');
  process.exit(1);
}

console.log("Sending request to Telegram...");
const start = Date.now();
fetch(`https://api.telegram.org/bot${botToken}/getMe`)
  .then(res => res.json())
  .then(data => console.log("Success in", Date.now() - start, "ms:", data))
  .catch(err => console.error("Error in", Date.now() - start, "ms:", err));
