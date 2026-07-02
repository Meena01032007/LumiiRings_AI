# Safety Backend

Production-style backend skeleton for women's safety monitoring.

## Run

```bash
cd backend
npm install
npm run dev
```

## Modules

- `auth` token issuing
- `auth` phone OTP issuing through Telegram bot delivery
- `users` profile
- `contacts` trusted contacts CRUD
- `monitoring` sessions and pings
- `alerts` manual SOS and ML escalation
- `realtime` websocket channel metadata endpoint

## Notes

- Current data layer is in-memory for scaffolding.
- Replace `utils/inMemoryStore.js` with PostgreSQL + Redis repositories.
- Integrate SMS/call providers in `alerts` module.
- Phone OTP delivery uses `@Lummiring_bot` through Telegram. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_DEFAULT_CHAT_ID=5875159397`; the recipient must start the bot first or Telegram will reject the message.
